import { after } from "next/server";
import type { AttemptOutcome } from "@/lib/ai/errors";
import { getKV, type KV } from "@/lib/kv";

/**
 * Metrics: a structured console log for every event, in-memory counters,
 * and (when Upstash is configured) running totals in one Redis hash that the
 * /stats page reads. Event payloads never include topic text in the totals.
 */
export type MetricEvent =
  | {
      type: "ai_attempt";
      step: string;
      model: string;
      attempt: number;
      outcome: AttemptOutcome;
      latencyMs: number;
    }
  | {
      type: "lesson_validation";
      ok: boolean;
      problems: string[];
      wordCount: number;
      regeneration: "validation" | "cut_off" | "user" | null;
    }
  | {
      type: "quiz_verification";
      agreedFirstTry: number;
      fixedByRegeneration: number;
      flagged: number;
      unverified: number;
    }
  | {
      type: "citations";
      step: "lesson" | "quiz";
      valid: number;
      bad: number;
    }
  | { type: "urls_removed"; step: string; count: number }
  | {
      type: "topic_check";
      /** Never the topic text itself. */
      result: "allowed" | "rejected" | "skipped" | "cached";
      source?: "blocklist" | "ai";
    }
  | {
      type: "cache";
      step: "outline" | "course" | "lesson" | "quiz";
      hit: boolean;
    }
  | { type: "course_started"; usedNotes: boolean; cached: boolean }
  | {
      type: "report";
      courseTopic: string;
      lessonIndex: number;
      reason: string;
      usedNotes: boolean;
    }
  | { type: "lesson_stream_error"; model: string; reason: "stalled" | "error" }
  | {
      /** One per withRetry call (all attempts together). */
      type: "ai_call";
      step: string;
      ok: boolean;
      attempts: number;
      usedFallback: boolean;
    };

export const STATS_KEY = "cc:v1:stats";

/** Totals kept for the /stats page. */
export type StatField =
  | "courses_generated"
  | "courses_from_cache"
  | "first_token_ms_total"
  | "first_token_count"
  | "lessons_validated"
  | "lessons_failed_validation"
  | "calls_retried"
  | "calls_recovered"
  | "fallback_used"
  | "quiz_agreed_first_try"
  | "quiz_fixed"
  | "quiz_flagged"
  | "quiz_unverified"
  | "topics_checked"
  | "topics_rejected"
  | "reports"
  | "urls_removed"
  | "citations_valid"
  | "citations_bad"
  | "cache_hits";

/** How one event changes the totals. Pure, so it can be unit-tested. */
export function eventToIncrements(
  event: MetricEvent,
): Partial<Record<StatField, number>> {
  switch (event.type) {
    case "course_started":
      return event.cached
        ? { courses_generated: 1, courses_from_cache: 1 }
        : { courses_generated: 1 };
    case "ai_attempt":
      // A lesson attempt "succeeds" when its first token arrives, so its
      // latency is the time to first token.
      return event.step === "lesson" && event.outcome === "success"
        ? { first_token_ms_total: event.latencyMs, first_token_count: 1 }
        : {};
    case "ai_call": {
      const inc: Partial<Record<StatField, number>> = {};
      if (event.attempts > 1) {
        inc.calls_retried = 1;
        if (event.ok) inc.calls_recovered = 1;
      }
      if (event.ok && event.usedFallback) inc.fallback_used = 1;
      return inc;
    }
    case "lesson_validation":
      return event.ok
        ? { lessons_validated: 1 }
        : { lessons_validated: 1, lessons_failed_validation: 1 };
    case "quiz_verification":
      return {
        quiz_agreed_first_try: event.agreedFirstTry,
        quiz_fixed: event.fixedByRegeneration,
        quiz_flagged: event.flagged,
        quiz_unverified: event.unverified,
      };
    case "topic_check":
      if (event.result === "rejected") {
        return { topics_checked: 1, topics_rejected: 1 };
      }
      return event.result === "allowed" ? { topics_checked: 1 } : {};
    case "report":
      return { reports: 1 };
    case "urls_removed":
      return { urls_removed: event.count };
    case "citations":
      return { citations_valid: event.valid, citations_bad: event.bad };
    case "cache":
      return event.hit && event.step !== "outline" ? { cache_hits: 1 } : {};
    default:
      return {};
  }
}

export async function persistIncrements(
  kv: KV,
  increments: Partial<Record<StatField, number>>,
): Promise<void> {
  const entries = Object.entries(increments).filter(([, n]) => n);
  await Promise.all(
    entries.map(([field, n]) => kv.hincrby(STATS_KEY, field, n as number)),
  );
}

const counters = new Map<string, number>();

function bump(key: string): void {
  counters.set(key, (counters.get(key) ?? 0) + 1);
}

export function recordMetric(event: MetricEvent): void {
  bump(event.type);
  if (event.type === "ai_attempt") bump(`ai_attempt:${event.outcome}`);
  if (process.env.NODE_ENV !== "test") {
    console.info("[metric]", JSON.stringify(event));
  }

  const kv = getKV();
  if (!kv) return;
  const increments = eventToIncrements(event);
  if (Object.keys(increments).length === 0) return;
  const write = persistIncrements(kv, increments).catch((error: unknown) => {
    // Stats are best-effort: never fail a request because of them.
    console.warn("[metric] could not save totals", error);
  });
  try {
    // Keep the serverless function alive until the write finishes.
    after(write);
  } catch {
    // Outside a request (e.g. tests): the promise still runs on its own.
  }
}

/** Totals for the /stats page, or null when Upstash isn't configured. */
export async function getStats(): Promise<Record<StatField, number> | null> {
  const kv = getKV();
  if (!kv) return null;
  const raw = (await kv.hgetall<Record<string, unknown>>(STATS_KEY)) ?? {};
  const out = {} as Record<StatField, number>;
  for (const [field, value] of Object.entries(raw)) {
    const n = Number(value);
    if (Number.isFinite(n)) out[field as StatField] = n;
  }
  return out;
}

export function getCounters(): Record<string, number> {
  return Object.fromEntries(counters);
}
