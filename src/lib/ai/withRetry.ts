import {
  AiFailedError,
  AttemptTimeoutError,
  type AttemptOutcome,
  classifyError,
  RateLimitedError,
  retryAfterSeconds,
} from "@/lib/ai/errors";
import { recordMetric } from "@/lib/metrics";

export type AttemptContext = {
  model: string;
  /** Aborted on timeout or when the caller's signal aborts. */
  signal: AbortSignal;
  attempt: number;
};

export type RetryOptions = {
  /** Label for metrics, e.g. "outline" or "lesson". */
  step: string;
  primaryModel: string;
  fallbackModel?: string;
  /**
   * Max time for one attempt to resolve. For streams, `fn` should resolve as
   * soon as the first token arrives, making this a first-token timeout.
   */
  timeoutMs: number;
  /** Retries on the same model for retryable failures. */
  maxRetries: number;
  /** Caller's signal, e.g. the request's signal (user pressed Stop). */
  signal?: AbortSignal;
  baseDelayMs?: number;
  /** Injectable for tests. */
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  random?: () => number;
};

export type RetryResult<T> = {
  value: T;
  model: string;
  attempts: number;
  usedFallback: boolean;
};

const RETRYABLE: ReadonlySet<AttemptOutcome> = new Set([
  "timeout",
  "server_error",
  "network_error",
  "invalid_output",
]);

function abortError(): DOMException {
  return new DOMException("The operation was aborted.", "AbortError");
}

export function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError());
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(abortError());
      },
      { once: true },
    );
  });
}

/**
 * Runs one attempt with its own AbortController. The controller aborts on
 * timeout and follows the caller's signal. On success it is NOT aborted,
 * so a stream returned by `fn` keeps flowing after the timeout window.
 */
async function runAttempt<T>(
  fn: (ctx: AttemptContext) => Promise<T>,
  ctx: Omit<AttemptContext, "signal">,
  timeoutMs: number,
  outer?: AbortSignal,
): Promise<T> {
  const controller = new AbortController();
  const onOuterAbort = () => controller.abort(outer?.reason);
  outer?.addEventListener("abort", onOuterAbort, { once: true });

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const err = new AttemptTimeoutError(timeoutMs);
      controller.abort(err);
      reject(err);
    }, timeoutMs);
  });

  try {
    return await Promise.race([
      fn({ ...ctx, signal: controller.signal }),
      timeout,
    ]);
  } catch (error) {
    // A failed attempt shouldn't keep listening to the caller's signal.
    outer?.removeEventListener("abort", onOuterAbort);
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Wraps an AI call with timeouts, retries (exponential backoff + jitter) and
 * model fallback.
 * - timeout / network / 5xx / invalid output → retry the same model, then
 *   give the fallback model one try.
 * - 429 → switch to the fallback immediately (Groq limits are per model);
 *   if the fallback is also limited → RateLimitedError.
 * - other 4xx (e.g. unknown model) → switch to the fallback immediately.
 * - 401/403 or unknown errors → fail right away.
 */
export async function withRetry<T>(
  fn: (ctx: AttemptContext) => Promise<T>,
  options: RetryOptions,
): Promise<RetryResult<T>> {
  const {
    step,
    primaryModel,
    fallbackModel,
    timeoutMs,
    maxRetries,
    signal,
    baseDelayMs = 500,
    sleep = defaultSleep,
    random = Math.random,
  } = options;

  const models =
    fallbackModel && fallbackModel !== primaryModel
      ? [primaryModel, fallbackModel]
      : [primaryModel];

  let modelIndex = 0;
  let retriesLeft = maxRetries;
  let retriesUsedOnModel = 0;
  let attempt = 0;
  let soonestRetryAfter: number | undefined;

  const switchToFallback = (freshRetries: boolean): boolean => {
    if (modelIndex >= models.length - 1) return false;
    modelIndex++;
    retriesLeft = freshRetries ? maxRetries : 0;
    retriesUsedOnModel = 0;
    return true;
  };

  // One summary event per call (on top of one per attempt) so the stats page
  // can show how often retries and the fallback model saved a request.
  const recordCall = (ok: boolean) => {
    if (signal?.aborted) return;
    recordMetric({
      type: "ai_call",
      step,
      ok,
      attempts: attempt,
      usedFallback: modelIndex > 0,
    });
  };

  try {
    return await runLoop();
  } catch (error) {
    recordCall(false);
    throw error;
  }

  async function runLoop(): Promise<RetryResult<T>> {
    for (;;) {
      if (signal?.aborted) throw abortError();
      attempt++;
      const model = models[modelIndex];
      const started = Date.now();

      try {
        const value = await runAttempt(
          fn,
          { model, attempt },
          timeoutMs,
          signal,
        );
        recordMetric({
          type: "ai_attempt",
          step,
          model,
          attempt,
          outcome: "success",
          latencyMs: Date.now() - started,
        });
        recordCall(true);
        return {
          value,
          model,
          attempts: attempt,
          usedFallback: modelIndex > 0,
        };
      } catch (error) {
        const outcome: AttemptOutcome = signal?.aborted
          ? "aborted"
          : classifyError(error);
        recordMetric({
          type: "ai_attempt",
          step,
          model,
          attempt,
          outcome,
          latencyMs: Date.now() - started,
        });

        if (outcome === "aborted") throw abortError();

        if (outcome === "rate_limited") {
          const wait = retryAfterSeconds(error);
          if (wait !== undefined) {
            soonestRetryAfter = Math.min(soonestRetryAfter ?? wait, wait);
          }
          if (switchToFallback(true)) continue;
          throw new RateLimitedError(soonestRetryAfter);
        }

        if (outcome === "model_error") {
          if (switchToFallback(true)) continue;
          throw new AiFailedError(outcome, { cause: error });
        }

        if (RETRYABLE.has(outcome)) {
          if (retriesLeft > 0) {
            retriesLeft--;
            const delay =
              baseDelayMs * 2 ** retriesUsedOnModel * (0.5 + random() * 0.5);
            retriesUsedOnModel++;
            await sleep(delay, signal);
            continue;
          }
          if (switchToFallback(false)) continue;
        }

        throw new AiFailedError(outcome, { cause: error });
      }
    }
  }
}
