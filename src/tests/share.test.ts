import { describe, expect, it, vi } from "vitest";
import type { Course } from "@/lib/schemas";

vi.stubEnv("DEV_MEMORY_KV", "1");
vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
const { loadSharedCourse, sanitizeForSharing, saveSharedCourse, newShareId } =
  await import("@/lib/share");

const base: Course = {
  id: "c1",
  topic: "cells",
  createdAt: new Date(0).toISOString(),
  usedNotes: true,
  outline: {
    courseTitle: "Cells",
    summary: "Read more at https://fake.example.com",
    lessons: [
      { title: "One", goal: "g" },
      { title: "Two", goal: "g" },
      { title: "Three", goal: "g" },
    ],
  },
  lessons: [
    {
      title: "One",
      markdown: "Cells divide [N1]. Fake [N9]. See www.scam.com now.",
      quiz: {
        questions: Array.from({ length: 3 }, () => ({
          question: "Q?",
          options: ["a", "b", "c", "d"],
          correctIndex: 0,
          explanation: "e",
          sourceChunkIds: ["N2", "N99"],
        })),
      },
    },
  ],
  noteChunks: [
    { id: "N1", text: "chunk one" },
    { id: "N2", text: "chunk two" },
    { id: "N3", text: "never cited — private" },
  ],
  notes: "THE FULL PRIVATE NOTES",
};

describe("sanitizeForSharing", () => {
  const shared = sanitizeForSharing(base, "abc123XYZ");

  it("never includes the full notes text", () => {
    expect(shared.notes).toBeUndefined();
    expect(JSON.stringify(shared)).not.toContain("THE FULL PRIVATE NOTES");
  });

  it("keeps only the note chunks that are actually cited", () => {
    expect(shared.noteChunks?.map((c) => c.id)).toEqual(["N1", "N2"]);
  });

  it("removes URLs and invalid citations", () => {
    expect(shared.outline.summary).not.toContain("http");
    expect(shared.lessons[0].markdown).toBe(
      "Cells divide [N1]. Fake . See now.",
    );
    expect(shared.lessons[0].quiz?.questions[0].sourceChunkIds).toEqual(["N2"]);
  });

  it("drops all chunks for courses not built from notes", () => {
    const plain = sanitizeForSharing(
      { ...base, usedNotes: false },
      "abc123XYZ",
    );
    expect(plain.noteChunks).toEqual([]);
  });
});

describe("share storage", () => {
  it("creates unguessable URL-safe ids", () => {
    const id = newShareId();
    expect(id).toMatch(/^[A-Za-z0-9_-]{12}$/);
    expect(newShareId()).not.toBe(id);
  });

  it("saves and loads a shared course", async () => {
    const id = await saveSharedCourse(base);
    const loaded = await loadSharedCourse(id);
    expect(loaded?.outline.courseTitle).toBe("Cells");
    expect(loaded?.shareId).toBe(id);
  });

  it("returns null for unknown or malformed ids", async () => {
    expect(await loadSharedCourse("doesNotExist1")).toBeNull();
    expect(await loadSharedCourse("../../etc")).toBeNull();
  });
});
