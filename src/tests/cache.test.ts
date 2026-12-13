import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Outline, Quiz } from "@/lib/schemas";

// Use the dev in-memory store so the cache logic runs without Upstash.
vi.stubEnv("DEV_MEMORY_KV", "1");
vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
const { cache, getCachedCourse, normalizeTopic, cacheKeys } =
  await import("@/lib/cache");

const outline: Outline = {
  courseTitle: "How Stocks Work",
  summary: "Intro.",
  lessons: [
    { title: "One", goal: "a" },
    { title: "Two", goal: "b" },
    { title: "Three", goal: "c" },
  ],
};
const quiz: Quiz = {
  questions: Array.from({ length: 3 }, (_, i) => ({
    question: `Q${i}`,
    options: ["a", "b", "c", "d"],
    correctIndex: 0,
    explanation: "e",
  })),
};

describe("normalizeTopic", () => {
  it("lowercases, trims and collapses spaces", () => {
    expect(normalizeTopic("  How   Stocks\tWork ")).toBe("how stocks work");
  });

  it("gives the same key for differently-typed versions of a topic", () => {
    expect(cacheKeys.outline("How Stocks Work")).toBe(
      cacheKeys.outline(" how  stocks work"),
    );
  });
});

describe("course cache", () => {
  beforeAll(async () => {
    await cache.setOutline("How Stocks Work", outline);
  });

  it("returns the cached outline for a normalized match", async () => {
    expect(await cache.getOutline("how stocks work")).toEqual(outline);
  });

  it("returns null for the whole course until every piece is cached", async () => {
    await cache.setLesson("how stocks work", outline, 0, "L0");
    await cache.setLesson("how stocks work", outline, 1, "L1");
    expect(await getCachedCourse("how stocks work", outline)).toBeNull();
  });

  it("returns the whole course once all lessons and quizzes exist", async () => {
    await cache.setLesson("how stocks work", outline, 2, "L2");
    for (const md of ["L0", "L1", "L2"]) {
      await cache.setQuiz("how stocks work", md, {
        quiz,
        flagged: md === "L1",
      });
    }
    const course = await getCachedCourse("HOW STOCKS WORK", outline);
    expect(course?.map((l) => l.markdown)).toEqual(["L0", "L1", "L2"]);
    expect(course?.[1].quizFlagged).toBe(true);
  });

  it("ignores cached data that no longer matches the schema", async () => {
    const { getKV } = await import("@/lib/kv");
    await getKV()?.set(cacheKeys.outline("broken"), { nope: true }, { ex: 60 });
    expect(await cache.getOutline("broken")).toBeNull();
  });
});
