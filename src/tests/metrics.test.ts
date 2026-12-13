import { describe, expect, it } from "vitest";
import { eventToIncrements, persistIncrements, STATS_KEY } from "@/lib/metrics";
import type { KV } from "@/lib/kv";
import { buildStatTiles, formatCount } from "@/lib/statsView";

describe("eventToIncrements", () => {
  it("counts courses and cache-served courses", () => {
    expect(
      eventToIncrements({
        type: "course_started",
        usedNotes: false,
        cached: false,
      }),
    ).toEqual({ courses_generated: 1 });
    expect(
      eventToIncrements({
        type: "course_started",
        usedNotes: false,
        cached: true,
      }),
    ).toEqual({ courses_generated: 1, courses_from_cache: 1 });
  });

  it("uses successful lesson attempts as time to first token", () => {
    const base = {
      type: "ai_attempt",
      model: "m",
      attempt: 1,
      latencyMs: 900,
    } as const;
    expect(
      eventToIncrements({ ...base, step: "lesson", outcome: "success" }),
    ).toEqual({
      first_token_ms_total: 900,
      first_token_count: 1,
    });
    expect(
      eventToIncrements({ ...base, step: "lesson", outcome: "timeout" }),
    ).toEqual({});
    expect(
      eventToIncrements({ ...base, step: "outline", outcome: "success" }),
    ).toEqual({});
  });

  it("tracks retries, recoveries and fallback use", () => {
    const call = { type: "ai_call", step: "quiz" } as const;
    expect(
      eventToIncrements({
        ...call,
        ok: true,
        attempts: 1,
        usedFallback: false,
      }),
    ).toEqual({});
    expect(
      eventToIncrements({ ...call, ok: true, attempts: 3, usedFallback: true }),
    ).toEqual({
      calls_retried: 1,
      calls_recovered: 1,
      fallback_used: 1,
    });
    expect(
      eventToIncrements({
        ...call,
        ok: false,
        attempts: 3,
        usedFallback: true,
      }),
    ).toEqual({
      calls_retried: 1,
    });
  });

  it("counts validation, quiz checks, topic checks and reports", () => {
    expect(
      eventToIncrements({
        type: "lesson_validation",
        ok: false,
        problems: ["too_short"],
        wordCount: 100,
        regeneration: null,
      }),
    ).toEqual({ lessons_validated: 1, lessons_failed_validation: 1 });
    expect(
      eventToIncrements({
        type: "quiz_verification",
        agreedFirstTry: 2,
        fixedByRegeneration: 1,
        flagged: 0,
        unverified: 0,
      }),
    ).toEqual({
      quiz_agreed_first_try: 2,
      quiz_fixed: 1,
      quiz_flagged: 0,
      quiz_unverified: 0,
    });
    expect(
      eventToIncrements({
        type: "topic_check",
        result: "rejected",
        source: "ai",
      }),
    ).toEqual({
      topics_checked: 1,
      topics_rejected: 1,
    });
    expect(
      eventToIncrements({ type: "topic_check", result: "skipped" }),
    ).toEqual({});
    expect(
      eventToIncrements({
        type: "report",
        courseTopic: "x",
        lessonIndex: 0,
        reason: "wrong",
        usedNotes: false,
      }),
    ).toEqual({ reports: 1 });
  });

  it("never stores topic text in the totals", () => {
    const inc = eventToIncrements({
      type: "report",
      courseTopic: "secret topic",
      lessonIndex: 0,
      reason: "wrong",
      usedNotes: false,
    });
    expect(JSON.stringify(inc)).not.toContain("secret");
  });
});

describe("persistIncrements", () => {
  it("adds non-zero values to the stats hash", async () => {
    const calls: [string, string, number][] = [];
    const kv = {
      hincrby: async (key: string, field: string, n: number) => {
        calls.push([key, field, n]);
        return n;
      },
    } as unknown as KV; // only hincrby is used here
    await persistIncrements(kv, { quiz_agreed_first_try: 3, quiz_flagged: 0 });
    expect(calls).toEqual([[STATS_KEY, "quiz_agreed_first_try", 3]]);
  });
});

describe("buildStatTiles", () => {
  it("shows dashes instead of dividing by zero", () => {
    const { hero, tiles } = buildStatTiles({});
    expect(hero.value).toBe("0");
    expect(tiles.find((t) => t.label === "Retry success rate")?.value).toBe(
      "—",
    );
    expect(
      tiles.find((t) => t.label === "Average time to first token")?.value,
    ).toBe("—");
  });

  it("computes rates and averages", () => {
    const { tiles } = buildStatTiles({
      first_token_ms_total: 3000,
      first_token_count: 2,
      lessons_validated: 20,
      lessons_failed_validation: 1,
      calls_retried: 4,
      calls_recovered: 3,
      quiz_agreed_first_try: 9,
      quiz_fixed: 1,
    });
    const value = (label: string) =>
      tiles.find((t) => t.label === label)?.value;
    expect(value("Average time to first token")).toBe("1.5 s");
    expect(value("Lessons failing validation")).toBe("5%");
    expect(value("Retry success rate")).toBe("75%");
    expect(value("Quiz answer keys confirmed")).toBe("90%");
  });

  it("compacts big numbers", () => {
    expect(formatCount(1284)).toBe("1,284");
    expect(formatCount(12900)).toBe("12.9K");
  });
});
