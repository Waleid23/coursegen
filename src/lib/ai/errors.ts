import {
  APICallError,
  JSONParseError,
  NoObjectGeneratedError,
  NoOutputGeneratedError,
  RetryError,
  TypeValidationError,
} from "ai";
import { ZodError } from "zod";

/** Both the primary and fallback models are rate-limited (Groq 429). */
export class RateLimitedError extends Error {
  constructor(readonly retryAfterSeconds?: number) {
    super("All models are rate-limited.");
    this.name = "RateLimitedError";
  }
}

/** Every attempt (including the fallback model) failed. */
export class AiFailedError extends Error {
  constructor(
    readonly lastOutcome: AttemptOutcome,
    options?: { cause?: unknown },
  ) {
    super(`AI call failed (last outcome: ${lastOutcome}).`, options);
    this.name = "AiFailedError";
  }
}

/** One attempt took longer than its timeout. */
export class AttemptTimeoutError extends Error {
  constructor(readonly timeoutMs: number) {
    super(`Attempt timed out after ${timeoutMs}ms.`);
    this.name = "AttemptTimeoutError";
  }
}

/** The model finished without producing any usable output. */
export class EmptyOutputError extends Error {
  constructor() {
    super("The model returned no output.");
    this.name = "EmptyOutputError";
  }
}

export type AttemptOutcome =
  | "success"
  | "timeout"
  | "rate_limited"
  | "server_error"
  | "network_error"
  | "invalid_output"
  | "model_error"
  | "auth_error"
  | "aborted"
  | "unknown_error";

/** Turns any thrown error into a category the retry logic can act on. */
export function classifyError(error: unknown): AttemptOutcome {
  if (RetryError.isInstance(error)) return classifyError(error.lastError);
  if (error instanceof AttemptTimeoutError) return "timeout";
  if (error instanceof EmptyOutputError) return "invalid_output";

  if (APICallError.isInstance(error)) {
    const status = error.statusCode;
    if (status === undefined) return "network_error";
    if (status === 429) return "rate_limited";
    if (status === 401 || status === 403) return "auth_error";
    if (status >= 500) return "server_error";
    // Groq returns 400 json_validate_failed when the model's JSON doesn't fit
    // the schema: that's bad output, worth retrying on the same model.
    if (error.responseBody?.includes("json_validate_failed")) {
      return "invalid_output";
    }
    // Other 4xx: unknown or decommissioned model, unsupported feature, etc.
    return "model_error";
  }

  if (
    NoObjectGeneratedError.isInstance(error) ||
    NoOutputGeneratedError.isInstance(error) ||
    TypeValidationError.isInstance(error) ||
    JSONParseError.isInstance(error) ||
    error instanceof ZodError
  ) {
    return "invalid_output";
  }

  // fetch() throws TypeError on DNS / connection failures.
  if (error instanceof TypeError) return "network_error";
  if (error instanceof DOMException && error.name === "AbortError") {
    return "aborted";
  }
  return "unknown_error";
}

/** Reads Groq's retry-after header (seconds) from a 429, if present. */
export function retryAfterSeconds(error: unknown): number | undefined {
  if (!APICallError.isInstance(error)) return undefined;
  const raw = error.responseHeaders?.["retry-after"];
  const seconds = raw ? Number.parseFloat(raw) : Number.NaN;
  return Number.isFinite(seconds) ? Math.ceil(seconds) : undefined;
}
