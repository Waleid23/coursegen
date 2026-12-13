"use client";

import { lessonColor } from "@/components/lessonColors";
import type { Course } from "@/lib/schemas";
import { deleteCourse, useSavedCourses } from "@/lib/storage";

type Props = {
  currentId: string | null;
  disabled: boolean;
  onOpen: (course: Course) => void;
};

/** "My courses": finished courses saved in this browser. */
export function MyCourses({ currentId, disabled, onOpen }: Props) {
  const courses = useSavedCourses();
  if (courses.length === 0) return null;

  return (
    <section aria-labelledby="my-courses" className="flex flex-col gap-3">
      <h2 id="my-courses" className="font-display text-xl font-semibold">
        My courses
      </h2>
      <ul className="flex flex-col gap-2">
        {courses.map((c, i) => (
          <li
            key={c.id}
            className={`flex items-center justify-between gap-3 rounded-2xl border bg-card px-4 py-3 transition ${
              c.id === currentId
                ? "border-gold-line shadow-md shadow-black/5"
                : "border-line"
            }`}
          >
            <div className="flex min-w-0 items-center gap-3">
              <span
                aria-hidden="true"
                className={`size-3 shrink-0 rounded-full ${lessonColor(i).dot}`}
              />
              <div className="min-w-0">
                <p className="truncate font-semibold">
                  {c.outline.courseTitle}
                </p>
                <p className="text-xs text-muted">
                  {new Date(c.createdAt).toLocaleDateString()} ·{" "}
                  {c.lessons.length} lessons
                  {c.usedNotes ? " · from your notes" : ""}
                  {c.shareId ? " · shared" : ""}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={() => onOpen(c)}
                disabled={disabled}
                className="rounded-lg border border-line shadow-sm px-3 py-1 text-sm font-medium hover:bg-paper focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none disabled:opacity-60"
              >
                Open
              </button>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(`Delete "${c.outline.courseTitle}"?`)) {
                    deleteCourse(c.id);
                  }
                }}
                disabled={disabled}
                aria-label={`Delete ${c.outline.courseTitle}`}
                className="rounded-lg px-3 py-1 text-sm text-red-600 hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:outline-none disabled:opacity-60 dark:text-red-400 dark:hover:bg-red-500/10"
              >
                Delete
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
