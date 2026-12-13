import "server-only";
import { AiFailedError, RateLimitedError } from "@/lib/ai/errors";
import {
  checkLimit,
  clientIp,
  LIMITS,
  type LimitBucket,
} from "@/lib/ratelimit";
import type { ApiError, ApiErrorCode } from "@/lib/schemas";

/**
 * Max request body. Notes (15k chars) + outline, or a lesson (12k) + cited
 * note chunks, stay well under this. Measured in characters so non-English
 * notes (multi-byte in UTF-8) aren't penalized.
 */
export const MAX_BODY_CHARS = 30_000;

export const RATE_LIMITED_MESSAGE =
  "Our free AI quota is busy — try again in a minute.";

export function errorResponse(
  message: string,
  status: number,
  code: ApiErrorCode,
  extra?: Pick<ApiError, "retryAfterSeconds" | "resetAt">,
): Response {
  const body: ApiError = { error: message, code, ...extra };
  return Response.json(body, { status });
}

const tooLarge = () =>
  errorResponse("That request is too large.", 413, "payload_too_large");

/**
 * Parses a JSON body. Returns a Response instead if it's too large or not
 * valid JSON.
 */
export async function readJson(
  request: Request,
  maxChars = MAX_BODY_CHARS,
): Promise<{ ok: true; body: unknown } | { ok: false; response: Response }> {
  // Cheap check first; the header can be missing or wrong, so check again.
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > maxChars * 4) return { ok: false, response: tooLarge() };
  let text: string;
  try {
    text = await request.text();
  } catch {
    return { ok: false, response: tooLarge() };
  }
  if (text.length > maxChars) return { ok: false, response: tooLarge() };
  try {
    return { ok: true, body: JSON.parse(text) };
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

const LIMIT_MESSAGES: Record<LimitBucket, string> = {
  course: `You've built ${LIMITS.course} courses this hour — that's the free limit.`,
  ai: "You've made a lot of requests this hour — please take a short break.",
  report: "Thanks — you've sent a lot of reports this hour.",
  share: "You've shared a lot of courses this hour — please try again later.",
};

/** Per-IP limit check. Returns a 429 Response if over the limit. */
export async function enforceLimit(
  bucket: LimitBucket,
  request: Request,
): Promise<Response | null> {
  const result = await checkLimit(bucket, clientIp(request));
  if (result.success) return null;
  return errorResponse(LIMIT_MESSAGES[bucket], 429, "too_many_requests", {
    resetAt: result.reset,
  });
}
