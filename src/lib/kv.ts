import "server-only";
import { Redis } from "@upstash/redis";

/**
 * Optional key-value store. Upstash Redis (free tier) when its env vars are
 * set; otherwise null, and every feature that uses it falls back.
 *
 * For local testing only, DEV_MEMORY_KV=1 uses an in-memory store (never in
 * production) so caching can be tried without an Upstash account.
 */
export type KV = {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, opts: { ex: number }): Promise<unknown>;
};

function memoryKV(): KV {
  const store = new Map<string, { value: unknown; expires: number }>();
  return {
    async get<T>(key: string) {
      const hit = store.get(key);
      if (!hit || hit.expires < Date.now()) return null;
      return structuredClone(hit.value) as T;
    },
    async set(key, value, { ex }) {
      store.set(key, {
        value: structuredClone(value),
        expires: Date.now() + ex * 1000,
      });
      return "OK";
    },
  };
}

let cached: KV | null | undefined;

export function getKV(): KV | null {
  if (cached !== undefined) return cached;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    cached = new Redis({ url, token });
  } else if (
    process.env.NODE_ENV !== "production" &&
    process.env.DEV_MEMORY_KV === "1"
  ) {
    cached = memoryKV();
  } else {
    cached = null;
  }
  return cached;
}

/** The Upstash client itself (needed by @upstash/ratelimit), or null. */
export function getUpstash(): Redis | null {
  const kv = getKV();
  return kv instanceof Redis ? kv : null;
}
