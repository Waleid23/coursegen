"use client";

import { useState } from "react";
import { CitationChip } from "@/components/CitationChip";
import type { NoteChunk } from "@/lib/notes";
import type { Quiz as QuizData } from "@/lib/schemas";

const LETTERS = ["A", "B", "C", "D"];

type Props = { quiz: QuizData; lessonIndex: number; chunks: NoteChunk[] };

export function Quiz({ quiz, lessonIndex, chunks }: Props) {
  const byId = new Map(chunks.map((c) => [c.id, c]));
  // answers[q] = option index the learner picked, or null if unanswered.
  const [answers, setAnswers] = useState<(number | null)[]>(() =>
    quiz.questions.map(() => null),
  );

  const answeredCount = answers.filter((a) => a !== null).length;
  const score = answers.filter(
    (a, i) => a !== null && a === quiz.questions[i].correctIndex,
  ).length;
  const finished = answeredCount === quiz.questions.length;

  function choose(qIndex: number, option: number) {
    setAnswers((prev) =>
      prev.map((a, i) => (i === qIndex && a === null ? option : a)),
    );
  }

  return (
    <section
      aria-label={`Practice quiz for lesson ${lessonIndex + 1}`}
      className="mt-6 rounded-lg border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <h4 className="font-semibold">Practice quiz</h4>
      <ol className="mt-3 flex flex-col gap-5">
        {quiz.questions.map((q, qi) => {
          const picked = answers[qi];
          const answered = picked !== null;
          const correct = picked === q.correctIndex;
          const groupId = `l${lessonIndex}-q${qi}`;
          return (
            <li key={qi}>
              <p id={groupId} className="font-medium">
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
                    "border-zinc-300 bg-white hover:border-blue-500 dark:border-zinc-700 dark:bg-zinc-950";
                  if (answered && isAnswer) {
                    tone =
                      "border-green-500 bg-green-50 dark:border-green-600 dark:bg-green-950";
                  } else if (answered && isPicked) {
                    tone =
                      "border-red-500 bg-red-50 dark:border-red-600 dark:bg-red-950";
                  } else if (answered) {
                    tone =
                      "border-zinc-200 bg-white opacity-60 dark:border-zinc-800 dark:bg-zinc-950";
                  }
                  return (
                    <button
                      key={oi}
                      type="button"
                      onClick={() => choose(qi, oi)}
                      disabled={answered}
                      aria-pressed={isPicked}
                      className={`flex gap-2 rounded-lg border px-3 py-2 text-left text-sm focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none ${tone}`}
                    >
                      <span className="font-semibold">{LETTERS[oi]}.</span>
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
                  <span className="text-zinc-700 dark:text-zinc-300">
                    {q.explanation}
                  </span>
                </p>
              )}
              {answered && (q.sourceChunkIds?.length ?? 0) > 0 && (
                <p className="mt-1 text-xs text-zinc-500">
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
        <div className="mt-5 flex items-center justify-between gap-4 border-t border-zinc-200 pt-4 dark:border-zinc-800">
          <p className="font-semibold" role="status">
            Score: {score} / {quiz.questions.length}
          </p>
          <button
            type="button"
            onClick={() => setAnswers(quiz.questions.map(() => null))}
            className="rounded-md border border-zinc-300 px-3 py-1 text-sm font-medium hover:bg-zinc-100 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            Try again
          </button>
        </div>
      )}
    </section>
  );
}
