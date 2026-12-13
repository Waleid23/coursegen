"use client";

import { type ReactNode, useRef, useState } from "react";
import { AccuracyNotice } from "@/components/AccuracyNotice";
import { LessonCard, type LessonState } from "@/components/LessonCard";
import { lessonColor } from "@/components/lessonColors";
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

function stepState(
  lesson: LessonState,
): "done" | "working" | "waiting" | "problem" {
  if (lesson.status === "error" || lesson.status === "stopped")
    return "problem";
  if (lesson.status === "streaming" || lesson.status === "improving")
    return "working";
  if (lesson.status === "pending") return "waiting";
  return lesson.quizStatus === "loading" ? "working" : "done";
}

const STEP_LABEL = {
  done: "ready",
  working: "being written",
  waiting: "coming up",
  problem: "needs a retry",
} as const;

/** A course shown one lesson at a time, with a lesson path to jump around. */
export function CourseView({
  outline,
  lessons,
  chunks,
  topic,
  actions,
  onRetryLesson,
  onRetryQuiz,
}: Props) {
  const [selected, setSelected] = useState(0);
  const topRef = useRef<HTMLDivElement>(null);
  const shown = Math.min(selected, lessons.length - 1);
  const lesson = lessons[shown];

  function goTo(index: number) {
    setSelected(index);
    const top = topRef.current;
    if (top && top.getBoundingClientRect().top < 0) {
      top.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  const next = lessons[shown + 1];
  const prev = lessons[shown - 1];

  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-col gap-3">
        <span
          className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${
            chunks.length
              ? "bg-teal-100 text-teal-800 dark:bg-teal-500/15 dark:text-teal-200"
              : "bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-200"
          }`}
        >
          {chunks.length
            ? "📒 Grounded in your notes"
            : "✦ Generated from general knowledge"}
        </span>
        <h2 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
          {outline.courseTitle}
        </h2>
        <p className="text-muted">{outline.summary}</p>
        <AccuracyNotice usedNotes={chunks.length > 0} />
        {actions}
      </header>

      <div ref={topRef} className="scroll-mt-20">
        <nav aria-label="Lessons">
          <ol className="flex items-start gap-1 overflow-x-auto pb-1">
            {lessons.map((l, i) => {
              const state = stepState(l);
              const color = lessonColor(i);
              const active = i === shown;
              return (
                <li key={i} className="flex min-w-0 flex-1 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => goTo(i)}
                    aria-current={active ? "step" : undefined}
                    aria-label={`Lesson ${i + 1}: ${l.title} (${STEP_LABEL[state]})`}
                    className={`group flex w-full min-w-16 flex-col items-center gap-1.5 rounded-2xl px-1 py-2 text-center transition focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:outline-none ${
                      active ? "bg-card shadow-md" : "hover:bg-card/60"
                    }`}
                  >
                    <span
                      className={`relative flex size-10 items-center justify-center rounded-full font-display text-lg font-extrabold text-white transition ${
                        state === "waiting"
                          ? "bg-line text-muted"
                          : state === "problem"
                            ? "bg-red-500"
                            : color.dot
                      } ${active ? `ring-4 ring-offset-2 ring-offset-paper ${color.ring}` : "group-hover:scale-105"}`}
                    >
                      {state === "done" ? "✓" : i + 1}
                      {state === "working" && (
                        <span
                          aria-hidden="true"
                          className={`absolute inset-0 animate-ping rounded-full opacity-40 ${color.dot}`}
                        />
                      )}
                    </span>
                    <span
                      className={`line-clamp-2 hidden text-xs leading-tight sm:block ${
                        active ? "font-semibold" : "text-muted"
                      }`}
                    >
                      {l.title}
                    </span>
                  </button>
                  {i < lessons.length - 1 && (
                    <span
                      aria-hidden="true"
                      className={`mb-6 hidden h-1 w-4 shrink-0 rounded-full sm:block ${
                        stepState(l) === "done" ? lessonColor(i).dot : "bg-line"
                      }`}
                    />
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
      </div>

      {lesson && (
        <LessonCard
          key={shown}
          index={shown}
          total={lessons.length}
          lesson={lesson}
          chunks={chunks}
          topic={topic}
          onRetry={onRetryLesson ? () => onRetryLesson(shown) : undefined}
          onRetryQuiz={onRetryQuiz ? () => onRetryQuiz(shown) : undefined}
        />
      )}

      <div className="flex items-center justify-between gap-3">
        {prev ? (
          <button
            type="button"
            onClick={() => goTo(shown - 1)}
            className="shrink-0 rounded-full border border-line bg-card px-4 py-2 text-sm font-semibold whitespace-nowrap hover:bg-paper focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:outline-none"
          >
            ← Lesson {shown}
          </button>
        ) : (
          <span />
        )}
        {next ? (
          <button
            type="button"
            onClick={() => goTo(shown + 1)}
            className="bg-brand max-w-[75%] truncate rounded-full px-5 py-2 font-display text-sm font-bold text-white shadow-lg shadow-pink-500/20 transition hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 focus-visible:ring-offset-paper focus-visible:outline-none"
          >
            Next: {next.title} →
          </button>
        ) : (
          lessons.every((l) => stepState(l) === "done") && (
            <p className="font-display font-bold">
              <span aria-hidden="true">🎉 </span>You&apos;ve reached the end of
              the course!
            </p>
          )
        )}
      </div>
    </section>
  );
}
