import type { AttemptOutcome } from "@/lib/ai/errors";

/**
 * Simple metrics. For now: structured console logs + in-memory counters.
 * (Upstash-backed counters for the /stats page come in a later phase.)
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
  | { type: "lesson_stream_error"; model: string; reason: "stalled" | "error" };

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
}

export function getCounters(): Record<string, number> {
  return Object.fromEntries(counters);
}
