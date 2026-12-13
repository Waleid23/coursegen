import { APICallError, JSONParseError } from "ai";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { AiFailedError, RateLimitedError } from "@/lib/ai/errors";
import { getCounters } from "@/lib/metrics";
import {
  type AttemptContext,
  type RetryOptions,
  withRetry,
} from "@/lib/ai/withRetry";

function apiError(
  statusCode: number,
  extra: Partial<{
    responseBody: string;
    responseHeaders: Record<string, string>;
  }> = {},
) {
  return new APICallError({
    message: `HTTP ${statusCode}`,
    url: "https://api.groq.com/test",
    requestBodyValues: {},
    statusCode,
    ...extra,
  });
}

const sleep = vi.fn(async () => {});

function opts(overrides: Partial<RetryOptions> = {}): RetryOptions {
  return {
    step: "test",
    primaryModel: "primary",
    fallbackModel: "fallback",
    timeoutMs: 1_000,
    maxRetries: 2,
    sleep,
    random: () => 0.5,
    ...overrides,
  };
}

/** Builds a fake AI call that runs each handler in turn. */
function scripted(...steps: Array<(ctx: AttemptContext) => Promise<string>>) {
  const calls: string[] = [];
  const fn = vi.fn(async (ctx: AttemptContext) => {
    calls.push(ctx.model);
    const step = steps[Math.min(calls.length - 1, steps.length - 1)];
    return step(ctx);
  });
  return { fn, calls };
}

const ok = async () => "done";
const fail = (error: unknown) => async () => {
  throw error;
};

describe("withRetry", () => {
  it("records one ai_call summary per call, success or failure", async () => {
    const before = getCounters().ai_call ?? 0;
    await withRetry(scripted(ok).fn, opts());
    await expect(
      withRetry(scripted(fail(apiError(401))).fn, opts()),
    ).rejects.toBeInstanceOf(AiFailedError);
    expect(getCounters().ai_call ?? 0).toBe(before + 2);
  });

  it("returns the value on first success", async () => {
    const { fn, calls } = scripted(ok);
    const result = await withRetry(fn, opts());
    expect(result).toMatchObject({
      value: "done",
      model: "primary",
      attempts: 1,
      usedFallback: false,
    });
    expect(calls).toEqual(["primary"]);
  });

  it("retries on invalid JSON, then succeeds on the same model", async () => {
    const bad = new JSONParseError({ text: "{oops", cause: new Error("bad") });
    const { fn, calls } = scripted(fail(bad), ok);
    const result = await withRetry(fn, opts());
    expect(result.value).toBe("done");
    expect(calls).toEqual(["primary", "primary"]);
  });

  it("retries when output fails Zod schema validation", async () => {
    const zodFailure = z.object({ a: z.string() }).safeParse({}).error;
    const { fn, calls } = scripted(fail(zodFailure), ok);
    await withRetry(fn, opts());
    expect(calls).toEqual(["primary", "primary"]);
  });

  it("treats Groq json_validate_failed (400) as invalid output and retries", async () => {
    const { fn, calls } = scripted(
      fail(
        apiError(400, {
          responseBody: '{"error":{"code":"json_validate_failed"}}',
        }),
      ),
      ok,
    );
    await withRetry(fn, opts());
    expect(calls).toEqual(["primary", "primary"]);
  });

  it("switches to the fallback model immediately on 429", async () => {
    const localSleep = vi.fn(async () => {});
    const { fn, calls } = scripted(fail(apiError(429)), ok);
    const result = await withRetry(fn, opts({ sleep: localSleep }));
    expect(calls).toEqual(["primary", "fallback"]);
    expect(result).toMatchObject({ model: "fallback", usedFallback: true });
    expect(localSleep).not.toHaveBeenCalled(); // no backoff before switching
  });

  it("throws RateLimitedError when the fallback is also rate-limited", async () => {
    const limited = apiError(429, { responseHeaders: { "retry-after": "12" } });
    const { fn, calls } = scripted(fail(limited));
    const promise = withRetry(fn, opts());
    await expect(promise).rejects.toBeInstanceOf(RateLimitedError);
    await expect(promise).rejects.toMatchObject({ retryAfterSeconds: 12 });
    expect(calls).toEqual(["primary", "fallback"]);
  });

  it("reports the sooner retry-after of the two rate-limited models", async () => {
    const { fn } = scripted(
      fail(apiError(429, { responseHeaders: { "retry-after": "8" } })),
      fail(apiError(429, { responseHeaders: { "retry-after": "40" } })),
    );
    await expect(withRetry(fn, opts())).rejects.toMatchObject({
      retryAfterSeconds: 8,
    });
  });

  it("switches to the fallback when the primary model doesn't exist (404)", async () => {
    const { fn, calls } = scripted(fail(apiError(404)), ok);
    const result = await withRetry(fn, opts());
    expect(calls).toEqual(["primary", "fallback"]);
    expect(result.model).toBe("fallback");
  });

  it("retries when an attempt times out", async () => {
    const hang = (ctx: AttemptContext) =>
      new Promise<string>((_, reject) => {
        ctx.signal.addEventListener("abort", () => reject(ctx.signal.reason));
      });
    const { fn, calls } = scripted(hang, ok);
    const result = await withRetry(fn, opts({ timeoutMs: 20 }));
    expect(result.value).toBe("done");
    expect(calls).toEqual(["primary", "primary"]);
    // The hung attempt's signal was aborted so the real request would stop.
    expect(fn.mock.calls[0][0].signal.aborted).toBe(true);
  });

  it("does not abort a successful attempt's signal after the timeout window", async () => {
    let signal: AbortSignal | undefined;
    const { fn } = scripted(async (ctx) => {
      signal = ctx.signal;
      return "stream-started";
    });
    await withRetry(fn, opts({ timeoutMs: 10 }));
    await new Promise((r) => setTimeout(r, 30));
    expect(signal?.aborted).toBe(false);
  });

  it("gives up after max retries plus one fallback attempt", async () => {
    const { fn, calls } = scripted(fail(apiError(503)));
    await expect(withRetry(fn, opts())).rejects.toMatchObject({
      name: "AiFailedError",
      lastOutcome: "server_error",
    });
    expect(calls).toEqual(["primary", "primary", "primary", "fallback"]);
  });

  it("gives up after max retries when there is no fallback", async () => {
    const { fn, calls } = scripted(fail(apiError(500)));
    await expect(
      withRetry(fn, opts({ fallbackModel: undefined })),
    ).rejects.toBeInstanceOf(AiFailedError);
    expect(calls).toEqual(["primary", "primary", "primary"]);
  });

  it("uses exponential backoff with jitter between retries", async () => {
    const delays: number[] = [];
    const { fn } = scripted(fail(apiError(500)), fail(apiError(500)), ok);
    await withRetry(
      fn,
      opts({
        baseDelayMs: 100,
        random: () => 1,
        sleep: async (ms) => void delays.push(ms),
      }),
    );
    expect(delays).toEqual([100, 200]);
  });

  it("does not retry on auth errors (401)", async () => {
    const { fn, calls } = scripted(fail(apiError(401)));
    await expect(withRetry(fn, opts())).rejects.toMatchObject({
      lastOutcome: "auth_error",
    });
    expect(calls).toEqual(["primary"]);
  });

  it("stops immediately when the caller aborts", async () => {
    const controller = new AbortController();
    const { fn, calls } = scripted(async () => {
      controller.abort();
      throw new DOMException("aborted", "AbortError");
    });
    await expect(
      withRetry(fn, opts({ signal: controller.signal })),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(calls).toEqual(["primary"]);
  });
});
