import "server-only";
import { randomBytes } from "node:crypto";
import { getKV } from "@/lib/kv";
import { validateCitations } from "@/lib/notes";
import { stripUrls } from "@/lib/safety";
import { Course } from "@/lib/schemas";

export const SHARE_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days
const key = (id: string) => `cc:v1:share:${id}`;
const ID_RE = /^[A-Za-z0-9_-]{8,32}$/;

export function shareEnabled(): boolean {
  return getKV() !== null;
}

/** 12-character random, URL-safe id (72 bits — not guessable). */
export function newShareId(): string {
  return randomBytes(9).toString("base64url");
}

/**
 * Shared courses are shown to other people, and the request comes from a
 * browser (not straight from the AI), so clean everything again on the
 * server: no URLs, no citations to chunks that aren't included, no notes
 * text beyond the cited chunks.
 */
export function sanitizeForSharing(course: Course, shareId: string): Course {
  const clean = (s: string) => stripUrls(s).text;
  const chunks = course.usedNotes ? (course.noteChunks ?? []) : [];
  const ids = new Set(chunks.map((c) => c.id));
  const citedIds = new Set<string>();

  const lessons = course.lessons.map((l) => {
    const cites = validateCitations(clean(l.markdown), ids);
    cites.used.forEach((id) => citedIds.add(id));
    const quiz = l.quiz && {
      questions: l.quiz.questions.map((q) => {
        const sources = (q.sourceChunkIds ?? []).filter((id) => ids.has(id));
        sources.forEach((id) => citedIds.add(id));
        return {
          ...q,
          question: clean(q.question),
          options: q.options.map(clean),
          explanation: clean(q.explanation),
          sourceChunkIds: sources.length ? sources : undefined,
        };
      }),
    };
    return { ...l, title: clean(l.title), markdown: cites.text, quiz };
  });

  return Course.parse({
    id: course.id,
    topic: clean(course.topic) || course.topic,
    createdAt: course.createdAt,
    usedNotes: course.usedNotes,
    outline: {
      courseTitle: clean(course.outline.courseTitle),
      summary: clean(course.outline.summary),
      lessons: course.outline.lessons.map((l) => ({
        title: clean(l.title),
        goal: clean(l.goal),
      })),
    },
    lessons,
    // Only the chunks actually cited; never the full notes text.
    noteChunks: chunks.filter((c) => citedIds.has(c.id)),
    shareId,
  });
}

export async function saveSharedCourse(course: Course): Promise<string> {
  const kv = getKV();
  if (!kv) throw new Error("Sharing isn't configured.");
  const id = newShareId();
  await kv.set(key(id), sanitizeForSharing(course, id), {
    ex: SHARE_TTL_SECONDS,
  });
  return id;
}

export async function loadSharedCourse(id: string): Promise<Course | null> {
  const kv = getKV();
  if (!kv || !ID_RE.test(id)) return null;
  try {
    const data = await kv.get<unknown>(key(id));
    return Course.safeParse(data).data ?? null;
  } catch (error) {
    console.error("[share] load failed:", error);
    return null;
  }
}
