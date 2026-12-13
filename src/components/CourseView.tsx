import { AccuracyNotice } from "@/components/AccuracyNotice";
import { LessonCard, type LessonState } from "@/components/LessonCard";
import type { ReactNode } from "react";
import type { NoteChunk } from "@/lib/notes";
import type { Outline } from "@/lib/schemas";

type Props = {
  outline: Outline;
  lessons: LessonState[];
  /** The user's note chunks; empty when the course wasn't built from notes. */
  chunks: NoteChunk[];
  topic: string;
  /** Extra controls under the course header (e.g. the Share button). */
  actions?: ReactNode;
  /** Undefined while a generation is running (retry disabled). */
  onRetryLesson?: (index: number) => void;
  onRetryQuiz?: (index: number) => void;
};

export function CourseView({
  outline,
  lessons,
  chunks,
  topic,
  actions,
  onRetryLesson,
  onRetryQuiz,
}: Props) {
  return (
    <section className="flex flex-col gap-6">
      <header>
        <span
          className={`mb-2 inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${
            chunks.length
              ? "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-100"
              : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
          }`}
        >
          {chunks.length
            ? "Grounded in your notes"
            : "Generated from general knowledge"}
        </span>
        <h2 className="text-2xl font-semibold">{outline.courseTitle}</h2>
        <p className="mt-1 text-zinc-600 dark:text-zinc-400">
          {outline.summary}
        </p>
      </header>
      {actions}
      <AccuracyNotice usedNotes={chunks.length > 0} />
      {lessons.map((lesson, i) => (
        <LessonCard
          key={i}
          index={i}
          lesson={lesson}
          chunks={chunks}
          topic={topic}
          onRetry={onRetryLesson ? () => onRetryLesson(i) : undefined}
          onRetryQuiz={onRetryQuiz ? () => onRetryQuiz(i) : undefined}
        />
      ))}
    </section>
  );
}
