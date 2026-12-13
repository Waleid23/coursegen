import { beforeEach, describe, expect, it } from "vitest";
import type { Course } from "@/lib/schemas";

/** Minimal browser stand-ins (tests run in Node). */
class FakeStorage {
  data = new Map<string, string>();
  quota = Infinity;
  broken = false;
  getItem(k: string) {
    if (this.broken) throw new Error("SecurityError");
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    if (this.broken) throw new Error("SecurityError");
    if (v.length > this.quota) throw new Error("QuotaExceededError");
    this.data.set(k, v);
  }
}
const storage = new FakeStorage();
Object.assign(globalThis, {
  window: Object.assign(new EventTarget(), { localStorage: storage }),
});

const { deleteCourse, listCourses, saveCourse } = await import("@/lib/storage");

function course(id: string): Course {
  return {
    id,
    topic: "how stocks work",
    createdAt: new Date(0).toISOString(),
    usedNotes: false,
    outline: {
      courseTitle: `Course ${id}`,
      summary: "s",
      lessons: [
        { title: "One", goal: "g" },
        { title: "Two", goal: "g" },
        { title: "Three", goal: "g" },
      ],
    },
    lessons: [{ title: "One", markdown: "## Hi\ntext" }],
  };
}

beforeEach(() => {
  storage.data.clear();
  storage.quota = Infinity;
  storage.broken = false;
});

describe("saved courses", () => {
  it("saves, lists newest first, and updates in place", () => {
    saveCourse(course("a"));
    saveCourse(course("b"));
    saveCourse({ ...course("a"), shareId: "xyz12345" });
    const list = listCourses();
    expect(list.map((c) => c.id)).toEqual(["a", "b"]);
    expect(list[0].shareId).toBe("xyz12345");
  });

  it("deletes a course", () => {
    saveCourse(course("a"));
    saveCourse(course("b"));
    deleteCourse("a");
    expect(listCourses().map((c) => c.id)).toEqual(["b"]);
  });

  it("ignores corrupt or outdated data instead of crashing", () => {
    storage.data.set("coursecraft:courses:v1", "{not json");
    expect(listCourses()).toEqual([]);
    storage.data.set(
      "coursecraft:courses:v1",
      JSON.stringify([{ old: "shape" }, course("ok")]),
    );
    expect(listCourses().map((c) => c.id)).toEqual(["ok"]);
  });

  it("drops the oldest courses when storage is full", () => {
    saveCourse(course("old"));
    saveCourse(course("mid"));
    storage.quota = JSON.stringify([course("new"), course("mid")]).length;
    expect(saveCourse(course("new"))).toBe(true);
    expect(listCourses().map((c) => c.id)).toEqual(["new", "mid"]);
  });

  it("doesn't throw when storage is disabled", () => {
    storage.broken = true;
    expect(() => saveCourse(course("a"))).not.toThrow();
    expect(saveCourse(course("a"))).toBe(false);
    expect(listCourses()).toEqual([]);
  });
});
