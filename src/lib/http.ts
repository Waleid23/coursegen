import "server-only";
import { AiFailedError, RateLimitedError } from "@/lib/ai/errors";
import type { ApiError, ApiErrorCode } from "@/lib/schemas";

export const RATE_LIMITED_MESSAGE =
  "Our free AI quota is busy — try again in a minute.";

export function errorResponse(
  message: string,
  status: number,
  code: ApiErrorCode,
  extra?: Pick<ApiError, "retryAfterSeconds">,
): Response {
  const body: ApiError = { error: message, code, ...extra };
  return Response.json(body, { status });
}

/** Parses a JSON body, returning a 400 Response if it isn't valid JSON. */
export async function readJson(
  request: Request,
): Promise<{ ok: true; body: unknown } | { ok: false; response: Response }> {
  try {
    return { ok: true, body: await request.json() };
  } catch {
    return {
      ok: false,
      response: errorResponse(
        "Request body must be JSON.",
        400,
        "invalid_input",
      ),
    };
  }
}

/** Maps errors from withRetry to friendly API responses. */
export function aiErrorResponse(step: string, error: unknown): Response {
  if (error instanceof RateLimitedError) {
    return errorResponse(RATE_LIMITED_MESSAGE, 429, "rate_limited", {
      retryAfterSeconds: error.retryAfterSeconds,
    });
  }
  if (error instanceof AiFailedError) {
    console.error(`[${step}] gave up:`, error.lastOutcome, error.cause);
  } else {
    console.error(`[${step}] unexpected error:`, error);
  }
  return errorResponse(
    "The AI couldn't finish this step. Please try again.",
    502,
    "ai_failed",
  );
}
