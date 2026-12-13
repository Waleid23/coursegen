import "server-only";
import { createHash } from "node:crypto";
import { getKV } from "@/lib/kv";
import { Outline, Quiz } from "@/lib/schemas";

/**
 * Cache for topic-only courses (never for courses built from notes, which
 * are private). Each piece is cached as the server produces it:
 *   outline  — by normalized topic
 *   lesson   — by topic + outline + lesson number
 *   quiz     — by topic + lesson text
 * No-op when no KV store is configured.
 */
export const CACHE_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days
const PREFIX = "cc:v1";

/** "  How   Stocks Work " → "how stocks work" */
export function normalizeTopic(topic: string): string {
  return topic.trim().toLowerCase().replace(/\s+/g, " ");
}

function hash(...parts: string[]): string {
  return createHash("sha256").update(parts.join("\u0000")).digest("hex");
}

export const cacheKeys = {
  outline: (topic: string) =>
    `${PREFIX}:outline:${hash(normalizeTopic(topic))}`,
  lesson: (topic: string, outline: Outline, index: number) =>
    `${PREFIX}:lesson:${hash(normalizeTopic(topic), JSON.stringify(outline))}:${index}`,
  quiz: (topic: string, lessonMarkdown: string) =>
    `${PREFIX}:quiz:${hash(normalizeTopic(topic), lessonMarkdown)}`,
};

export type CachedQuiz = { quiz: Quiz; flagged: boolean };

async function read<T>(key: string, parse: (v: unknown) => T | null) {
  const kv = getKV();
  if (!kv) return null;
  try {
    const value = await kv.get<unknown>(key);
    return value === null ? null : parse(value);
  } catch (error) {
    console.error("[cache] read failed:", error);
    return null; // a cache problem should never break the app
  }
}

async function write(key: string, value: unknown): Promise<void> {
  const kv = getKV();
  if (!kv) return;
  try {
    await kv.set(key, value, { ex: CACHE_TTL_SECONDS });
  } catch (error) {
    console.error("[cache] write failed:", error);
  }
}

export const cache = {
  enabled: () => getKV() !== null,

  getOutline: (topic: string) =>
    read(cacheKeys.outline(topic), (v) => Outline.safeParse(v).data ?? null),
  setOutline: (topic: string, outline: Outline) =>
    write(cacheKeys.outline(topic), outline),

  getLesson: (topic: string, outline: Outline, index: number) =>
    read(cacheKeys.lesson(topic, outline, index), (v) =>
      typeof v === "string" && v.length > 0 ? v : null,
    ),
  setLesson: (topic: string, outline: Outline, index: number, md: string) =>
    write(cacheKeys.lesson(topic, outline, index), md),

  getQuiz: (topic: string, lessonMarkdown: string) =>
    read(cacheKeys.quiz(topic, lessonMarkdown), (v) => {
      const obj = v as Partial<CachedQuiz> | null;
      const quiz = Quiz.safeParse(obj?.quiz).data;
      return quiz ? { quiz, flagged: Boolean(obj?.flagged) } : null;
    }),
  setQuiz: (topic: string, lessonMarkdown: string, value: CachedQuiz) =>
    write(cacheKeys.quiz(topic, lessonMarkdown), value),
};

/**
 * A whole cached course (outline + every lesson + every quiz), or null if
 * any piece is missing. Used to show a cached course instantly.
 */
export async function getCachedCourse(topic: string, outline: Outline) {
  const lessons = await Promise.all(
    outline.lessons.map((_, i) => cache.getLesson(topic, outline, i)),
  );
  if (lessons.some((l) => l === null)) return null;
  const quizzes = await Promise.all(
    lessons.map((md) => cache.getQuiz(topic, md as string)),
  );
  if (quizzes.some((q) => q === null)) return null;
  return lessons.map((markdown, i) => ({
    markdown: markdown as string,
    quiz: (quizzes[i] as CachedQuiz).quiz,
    quizFlagged: (quizzes[i] as CachedQuiz).flagged,
  }));
}
