"use client";

import { CitationChip } from "@/components/CitationChip";
import type { NoteChunk } from "@/lib/notes";
import type { Quiz as QuizData } from "@/lib/schemas";

const LETTERS = ["A", "B", "C", "D"];
const SCORE_MESSAGE = [
  "Every expert started here. Give it another go!",
  "Good start! Reread the lesson and try again.",
  "So close! Nearly perfect.",
  "Perfect score! You nailed it.",
];

/** The learner's picks: answers[q] = option index, or null if unanswered. */
export type QuizAnswers = (number | null)[];

type Props = {
  quiz: QuizData;
  lessonIndex: number;
  chunks: NoteChunk[];
  /** Kept by the parent so answers survive switching lessons. */
  answers: QuizAnswers;
  onAnswersChange: (answers: QuizAnswers) => void;
};

export function emptyAnswers(quiz: QuizData): QuizAnswers {
  return quiz.questions.map(() => null);
}

export function quizScore(quiz: QuizData, answers: QuizAnswers): number {
  return answers.filter(
    (a, i) => a !== null && a === quiz.questions[i]?.correctIndex,
  ).length;
}

export function Quiz({
  quiz,
  lessonIndex,
  chunks,
  answers,
  onAnswersChange,
}: Props) {
  const byId = new Map(chunks.map((c) => [c.id, c]));

  const answeredCount = answers.filter((a) => a !== null).length;
  const score = quizScore(quiz, answers);
  const finished = answeredCount === quiz.questions.length;

  function choose(qIndex: number, option: number) {
    onAnswersChange(
      answers.map((a, i) => (i === qIndex && a === null ? option : a)),
    );
  }

  return (
    <section
      aria-label={`Practice quiz for lesson ${lessonIndex + 1}`}
      className="mt-8 rounded-3xl border border-line bg-paper p-4 sm:p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <h4 className="font-display text-xl font-semibold">Quick check</h4>
        <p className="text-sm font-medium text-muted">
          {answeredCount}/{quiz.questions.length} answered
        </p>
      </div>
      <ol className="mt-4 flex flex-col gap-6">
        {quiz.questions.map((q, qi) => {
          const picked = answers[qi];
          const answered = picked !== null;
          const correct = picked === q.correctIndex;
          const groupId = `l${lessonIndex}-q${qi}`;
          return (
            <li key={qi}>
              <p id={groupId} className="font-semibold">
                {qi + 1}. {q.question}
              </p>
              {q.flagged && (
                <p className="mt-1 text-sm text-amber-700 dark:text-amber-300">
                  ⚠️ This answer may be wrong — check it.
                </p>
              )}
              <div
                role="group"
                aria-labelledby={groupId}
                className="mt-2 grid gap-2 sm:grid-cols-2"
              >
                {q.options.map((option, oi) => {
                  const isPicked = picked === oi;
                  const isAnswer = oi === q.correctIndex;
                  let tone =
                    "border-line bg-card hover:-translate-y-0.5 hover:border-gold-line hover:shadow-md";
                  if (answered && isAnswer) {
                    tone = `border-green-500 bg-green-50 dark:border-green-500/70 dark:bg-green-500/10 ${isPicked ? "animate-pop" : ""}`;
                  } else if (answered && isPicked) {
                    tone =
                      "border-red-400 bg-red-50 dark:border-red-500/70 dark:bg-red-500/10";
                  } else if (answered) {
                    tone = "border-line bg-card opacity-50";
                  }
                  return (
                    <button
                      key={oi}
                      type="button"
                      onClick={() => choose(qi, oi)}
                      disabled={answered}
                      aria-pressed={isPicked}
                      className={`flex items-center gap-3 rounded-2xl border-2 px-3 py-2.5 text-left text-sm transition focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none ${tone}`}
                    >
                      <span
                        aria-hidden="true"
                        className={`flex size-7 shrink-0 items-center justify-center rounded-full font-display text-xs font-semibold ${
                          answered && isAnswer
                            ? "bg-green-500 text-white"
                            : answered && isPicked
                              ? "bg-red-500 text-white"
                              : "bg-paper"
                        }`}
                      >
                        {answered && isAnswer
                          ? "✓"
                          : answered && isPicked
                            ? "✕"
                            : LETTERS[oi]}
                      </span>
                      <span className="sr-only">{LETTERS[oi]}.</span>
                      <span>{option}</span>
                    </button>
                  );
                })}
              </div>
              {answered && (
                <p
                  role="status"
                  className={`mt-2 text-sm ${correct ? "text-green-700 dark:text-green-400" : "text-red-700 dark:text-red-400"}`}
                >
                  <strong>{correct ? "Correct!" : "Not quite."}</strong>{" "}
                  <span className="text-muted">{q.explanation}</span>
                </p>
              )}
              {answered && (q.sourceChunkIds?.length ?? 0) > 0 && (
                <p className="mt-1 text-xs text-muted">
                  From your notes:{" "}
                  {q.sourceChunkIds?.map((id) => {
                    const chunk = byId.get(id);
                    return chunk ? (
                      <CitationChip key={id} chunk={chunk} />
                    ) : null;
                  })}
                </p>
              )}
            </li>
          );
        })}
      </ol>
      {finished && (
        <div className="animate-rise mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-card p-4 shadow-md">
          <div className="flex items-center gap-3" role="status">
            <div>
              <p className="font-display text-2xl font-semibold">
                {score} / {quiz.questions.length}
              </p>
              <p className="text-sm text-muted">
                {SCORE_MESSAGE[score] ?? "Nice work!"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onAnswersChange(emptyAnswers(quiz))}
            className="rounded-lg border border-line shadow-sm px-4 py-1.5 text-sm font-semibold hover:bg-paper focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none"
          >
            Try again
          </button>
        </div>
      )}
    </section>
  );
}
