import "server-only";
import { Ratelimit } from "@upstash/ratelimit";
import { getUpstash } from "@/lib/kv";

/** Per-IP limits, per sliding hour. */
export const LIMITS = {
  /** New courses (outline requests). */
  course: 5,
  /** Lesson + quiz requests (a 5-lesson course with retries uses ~15). */
  ai: 80,
  /** Problem reports. */
  report: 20,
  /** Share links created. */
  share: 10,
} as const;
export type LimitBucket = keyof typeof LIMITS;

const WINDOW_MS = 60 * 60 * 1000;

export type LimitResult = {
  success: boolean;
  limit: number;
  remaining: number;
  /** Unix ms when the next request will be allowed. */
  reset: number;
};

/**
 * In-memory sliding-window limiter, used when Upstash isn't configured.
 * NOTE: on serverless hosts each instance has its own memory, and it resets
 * on cold starts, so limits are approximate. That's an acceptable fallback;
 * configure Upstash for exact limits.
 */
const memory = new Map<string, number[]>();
const MAX_KEYS = 10_000;

export function memoryLimit(
  key: string,
  limit: number,
  now = Date.now(),
): LimitResult {
  const windowStart = now - WINDOW_MS;
  const hits = (memory.get(key) ?? []).filter((t) => t > windowStart);
  if (hits.length >= limit) {
    memory.set(key, hits);
    return { success: false, limit, remaining: 0, reset: hits[0] + WINDOW_MS };
  }
  hits.push(now);
  if (!memory.has(key) && memory.size >= MAX_KEYS) {
    // Simple memory guard: drop the oldest key.
    const oldest = memory.keys().next().value;
    if (oldest !== undefined) memory.delete(oldest);
  }
  memory.set(key, hits);
  return {
    success: true,
    limit,
    remaining: limit - hits.length,
    reset: hits[0] + WINDOW_MS,
  };
}

export function resetMemoryLimits(): void {
  memory.clear();
}

const upstashLimiters = new Map<LimitBucket, Ratelimit>();

function upstashLimiter(bucket: LimitBucket): Ratelimit | null {
  const redis = getUpstash();
  if (!redis) return null;
  let limiter = upstashLimiters.get(bucket);
  if (!limiter) {
    limiter = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(LIMITS[bucket], "1 h"),
      prefix: `cc:rl:${bucket}`,
    });
    upstashLimiters.set(bucket, limiter);
  }
  return limiter;
}

export async function checkLimit(
  bucket: LimitBucket,
  ip: string,
): Promise<LimitResult> {
  const limiter = upstashLimiter(bucket);
  if (limiter) {
    try {
      const { success, limit, remaining, reset } = await limiter.limit(ip);
      return { success, limit, remaining, reset };
    } catch (error) {
      // Upstash down: fall back to memory rather than blocking everyone.
      console.error("[ratelimit] Upstash failed, using memory:", error);
    }
  }
  return memoryLimit(`${bucket}:${ip}`, LIMITS[bucket]);
}

/** Client IP from proxy headers (Vercel sets x-forwarded-for). */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}
