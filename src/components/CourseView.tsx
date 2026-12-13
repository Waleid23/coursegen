"use client";

import { type ReactNode, useRef, useState } from "react";
import { AccuracyNotice } from "@/components/AccuracyNotice";
import { LessonCard, type LessonState } from "@/components/LessonCard";
import { type QuizAnswers, quizScore } from "@/components/Quiz";
import type { NoteChunk } from "@/lib/notes";
import type { Outline, Quiz as QuizData } from "@/lib/schemas";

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

type StepState = "done" | "working" | "waiting" | "problem";

function stepState(lesson: LessonState): StepState {
  if (lesson.status === "error" || lesson.status === "stopped")
    return "problem";
  if (lesson.status === "streaming" || lesson.status === "improving")
    return "working";
  if (lesson.status === "pending") return "waiting";
  return lesson.quizStatus === "loading" ? "working" : "done";
}

const STEP_LABEL: Record<StepState, string> = {
  done: "ready",
  working: "being written",
  waiting: "coming up",
  problem: "needs a retry",
};

/** Answers are stored per lesson and per quiz, so a regenerated quiz starts fresh. */
function answersKey(index: number, quiz: QuizData): string {
  return `${index}|${quiz.questions[0]?.question ?? ""}`;
}

/**
 * A course shown one lesson at a time. On wide screens: lesson list on the
 * left, the lesson in the middle, progress and quiz scores on the right.
 */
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
  const [visited, setVisited] = useState<Set<number>>(() => new Set([0]));
  const [answers, setAnswers] = useState<Record<string, QuizAnswers>>({});
  const topRef = useRef<HTMLDivElement>(null);
  const shown = Math.min(selected, lessons.length - 1);
  const lesson = lessons[shown];

  function goTo(index: number) {
    setSelected(index);
    setVisited((prev) => new Set(prev).add(index));
    const top = topRef.current;
    if (top && top.getBoundingClientRect().top < 0) {
      top.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  const next = lessons[shown + 1];
  const prev = lessons[shown - 1];
  const readyCount = lessons.filter((l) => stepState(l) === "done").length;
  const openedCount = [...visited].filter((i) => i < lessons.length).length;

  return (
    <section className="flex flex-col gap-8">
      <header className="mx-auto flex w-full max-w-3xl flex-col gap-3">
        <span className="w-fit rounded-lg bg-gold-soft px-3 py-1 text-xs font-semibold text-gold-ink">
          {chunks.length
            ? "Grounded in your notes"
            : "Generated from general knowledge"}
        </span>
        <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
          {outline.courseTitle}
        </h2>
        <p className="text-muted">{outline.summary}</p>
        <AccuracyNotice usedNotes={chunks.length > 0} />
        {actions}
      </header>

      <div
        ref={topRef}
        className="grid scroll-mt-20 gap-6 lg:grid-cols-[13rem_minmax(0,1fr)_14rem] lg:gap-8"
      >
        {/* Lesson list: a row on small screens, a sticky column on wide ones. */}
        <nav aria-label="Lessons" className="lg:sticky lg:top-20 lg:self-start">
          <p className="mb-3 hidden text-xs font-semibold tracking-wide text-muted uppercase lg:block">
            Lessons
          </p>
          <ol className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:gap-1.5 lg:overflow-visible">
            {lessons.map((l, i) => {
              const state = stepState(l);
              const active = i === shown;
              return (
                <li key={i} className="min-w-0 flex-1 lg:flex-none">
                  <button
                    type="button"
                    onClick={() => goTo(i)}
                    aria-current={active ? "step" : undefined}
                    aria-label={`Lesson ${i + 1}: ${l.title} (${STEP_LABEL[state]})`}
                    className={`group flex w-full min-w-16 flex-col items-center gap-1.5 rounded-2xl px-1 py-2 text-center transition focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none lg:flex-row lg:gap-3 lg:px-2 lg:text-left ${
                      active
                        ? "bg-card shadow-md shadow-black/5"
                        : "hover:bg-card/60"
                    }`}
                  >
                    <span
                      className={`relative flex size-9 shrink-0 items-center justify-center rounded-full font-display font-semibold transition ${
                        state === "waiting"
                          ? "border border-line bg-card text-muted"
                          : state === "problem"
                            ? "bg-red-500 text-white"
                            : "bg-gold text-on-gold"
                      } ${active ? "ring-4 ring-gold-line ring-offset-2 ring-offset-paper" : ""}`}
                    >
                      {state === "done" ? "✓" : i + 1}
                      {state === "working" && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 animate-ping rounded-full bg-gold opacity-40"
                        />
                      )}
                    </span>
                    <span
                      className={`line-clamp-2 hidden text-xs leading-tight sm:block lg:text-sm ${
                        active ? "font-semibold" : "text-muted"
                      }`}
                    >
                      {l.title}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        <div className="flex min-w-0 flex-col gap-6">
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
              quizAnswers={
                lesson.quiz
                  ? answers[answersKey(shown, lesson.quiz)]
                  : undefined
              }
              onQuizAnswersChange={(a) => {
                if (!lesson.quiz) return;
                const key = answersKey(shown, lesson.quiz);
                setAnswers((prev) => ({ ...prev, [key]: a }));
              }}
            />
          )}

          <div className="flex items-center justify-between gap-3">
            {prev ? (
              <button
                type="button"
                onClick={() => goTo(shown - 1)}
                className="shrink-0 rounded-lg border border-line shadow-sm bg-card px-4 py-2 text-sm font-semibold whitespace-nowrap hover:bg-paper focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none"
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
                className="max-w-[75%] truncate rounded-lg bg-gold px-5 py-2 font-display text-sm font-semibold text-on-gold shadow-lg shadow-black/5 transition hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-paper focus-visible:outline-none"
              >
                Next: {next.title} →
              </button>
            ) : (
              readyCount === lessons.length && (
                <p className="font-display font-semibold">
                  You&apos;ve reached the end of the course.
                </p>
              )
            )}
          </div>
        </div>

        {/* Progress panel: wide screens only. */}
        <aside
          aria-label="Your progress"
          className="hidden lg:sticky lg:top-20 lg:flex lg:flex-col lg:gap-4 lg:self-start"
        >
          <div className="rounded-2xl border border-line bg-card p-4">
            <p className="text-xs font-semibold tracking-wide text-muted uppercase">
              Your progress
            </p>
            <p className="mt-2 font-display text-2xl font-semibold">
              {openedCount}{" "}
              <span className="text-base font-normal text-muted">
                of {lessons.length} lessons opened
              </span>
            </p>
            <div
              role="progressbar"
              aria-label="Lessons opened"
              aria-valuemin={0}
              aria-valuemax={lessons.length}
              aria-valuenow={openedCount}
              className="mt-3 h-2 overflow-hidden rounded-full bg-gold-soft"
            >
              <div
                className="h-full rounded-full bg-gold transition-all"
                style={{ width: `${(openedCount / lessons.length) * 100}%` }}
              />
            </div>
          </div>

          <div className="rounded-2xl border border-line bg-card p-4">
            <p className="text-xs font-semibold tracking-wide text-muted uppercase">
              Quiz scores
            </p>
            <ul className="mt-2 flex flex-col gap-1.5 text-sm">
              {lessons.map((l, i) => {
                const quiz = l.quiz;
                const picked = quiz ? answers[answersKey(i, quiz)] : undefined;
                const finished =
                  quiz && picked && picked.every((a) => a !== null);
                return (
                  <li
                    key={i}
                    className="flex items-center justify-between gap-2"
                  >
                    <span
                      className={i === shown ? "font-semibold" : "text-muted"}
                    >
                      Lesson {i + 1}
                    </span>
                    <span className="tabular-nums">
                      {finished && quiz
                        ? `${quizScore(quiz, picked)} / ${quiz.questions.length}`
                        : quiz
                          ? "Not taken"
                          : "—"}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </aside>
      </div>
    </section>
  );
}
