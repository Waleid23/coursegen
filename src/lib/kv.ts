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
  hincrby(key: string, field: string, increment: number): Promise<number>;
  hgetall<T extends Record<string, unknown>>(key: string): Promise<T | null>;
};

type MemoryEntry = { value: unknown; expires: number };

function memoryKV(): KV {
  // Kept on globalThis: in dev, Next loads route handlers and pages as
  // separate module copies, and they must see the same store.
  const g = globalThis as { __ccMemoryKV?: Map<string, MemoryEntry> };
  const store = (g.__ccMemoryKV ??= new Map<string, MemoryEntry>());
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
    async hincrby(key, field, increment) {
      const hit = store.get(key);
      const hash = (hit?.value ?? {}) as Record<string, number>;
      hash[field] = (hash[field] ?? 0) + increment;
      store.set(key, { value: hash, expires: Number.POSITIVE_INFINITY });
      return hash[field];
    },
    async hgetall<T extends Record<string, unknown>>(key: string) {
      const hit = store.get(key);
      return hit ? (structuredClone(hit.value) as T) : null;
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
