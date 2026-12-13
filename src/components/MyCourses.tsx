"use client";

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
      <h2 id="my-courses" className="text-lg font-semibold">
        My courses
      </h2>
      <ul className="flex flex-col gap-2">
        {courses.map((c) => (
          <li
            key={c.id}
            className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 ${
              c.id === currentId
                ? "border-blue-400 bg-blue-50 dark:border-blue-700 dark:bg-blue-950"
                : "border-zinc-200 dark:border-zinc-800"
            }`}
          >
            <div className="min-w-0">
              <p className="truncate font-medium">{c.outline.courseTitle}</p>
              <p className="text-xs text-zinc-500">
                {new Date(c.createdAt).toLocaleDateString()} ·{" "}
                {c.lessons.length} lessons
                {c.usedNotes ? " · from your notes" : ""}
                {c.shareId ? " · shared" : ""}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={() => onOpen(c)}
                disabled={disabled}
                className="rounded-md border border-zinc-300 px-3 py-1 text-sm font-medium hover:bg-zinc-100 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none disabled:opacity-60 dark:border-zinc-700 dark:hover:bg-zinc-800"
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
                className="rounded-md px-3 py-1 text-sm text-red-600 hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:outline-none disabled:opacity-60 dark:text-red-400 dark:hover:bg-red-950"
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
