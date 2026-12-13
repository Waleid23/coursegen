import { CheckLinks } from "@/components/CheckLinks";
import { LessonMarkdown } from "@/components/LessonMarkdown";
import { Quiz } from "@/components/Quiz";
import { ReportProblem } from "@/components/ReportProblem";
import type { NoteChunk } from "@/lib/notes";
import type { Quiz as QuizData } from "@/lib/schemas";

export type LessonStatus =
  "pending" | "streaming" | "improving" | "done" | "stopped" | "error";

export type QuizStatus = "none" | "loading" | "done" | "stopped" | "error";

export type LessonState = {
  title: string;
  goal: string;
  markdown: string;
  status: LessonStatus;
  error?: string;
  quizStatus: QuizStatus;
  quiz?: QuizData;
  quizFlagged?: boolean;
  quizError?: string;
};

const statusLabel: Record<LessonStatus, string | null> = {
  pending: "Waiting…",
  streaming: "Writing…",
  improving: "Improving…",
  done: null,
  stopped: "Stopped",
  error: "Failed",
};

type Props = {
  index: number;
  lesson: LessonState;
  /** The user's note chunks (empty if no notes), for citation chips. */
  chunks: NoteChunk[];
  /** Course topic, for the "Check this topic" links and reports. */
  topic: string;
  /** Shown on failed/stopped lessons when no other generation is running. */
  onRetry?: () => void;
  /** Shown when the quiz failed or was stopped and nothing else is running. */
  onRetryQuiz?: () => void;
};

export function LessonCard({
  index,
  lesson,
  chunks,
  topic,
  onRetry,
  onRetryQuiz,
}: Props) {
  const label = statusLabel[lesson.status];
  const canRetry =
    onRetry && (lesson.status === "error" || lesson.status === "stopped");

  return (
    <article
      className="rounded-xl border border-zinc-200 p-5 dark:border-zinc-800"
      aria-busy={lesson.status === "streaming" || lesson.status === "improving"}
    >
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-wide text-blue-600 uppercase dark:text-blue-400">
            Lesson {index + 1}
          </p>
          <h3 className="text-xl font-semibold">{lesson.title}</h3>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            {lesson.goal}
          </p>
        </div>
        {label && (
          <span className="shrink-0 rounded-full bg-zinc-100 px-2.5 py-1 text-xs text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
            {label}
          </span>
        )}
      </header>

      {lesson.status === "improving" && !lesson.markdown && (
        <p className="mt-4 text-sm text-zinc-500">Improving this lesson…</p>
      )}

      {lesson.markdown && (
        <div className="prose prose-zinc dark:prose-invert mt-4 max-w-none">
          <LessonMarkdown markdown={lesson.markdown} chunks={chunks} />
        </div>
      )}

      {(lesson.status === "error" || canRetry) && (
        <div className="mt-4 flex items-center justify-between gap-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
          <span>
            {lesson.status === "error"
              ? (lesson.error ?? "Something went wrong.")
              : "This lesson was stopped before it finished."}
          </span>
          {canRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="shrink-0 rounded-md border border-current px-3 py-1 font-medium hover:opacity-80 focus-visible:ring-2 focus-visible:ring-current focus-visible:outline-none"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {lesson.status === "done" && lesson.quizStatus === "loading" && (
        <p
          role="status"
          className="mt-6 rounded-lg bg-zinc-50 px-4 py-3 text-sm text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400"
        >
          Creating practice quiz and double-checking the answers…
        </p>
      )}
      {lesson.quiz && lesson.quizStatus === "done" && (
        <Quiz
          key={lesson.quiz.questions[0]?.question}
          quiz={lesson.quiz}
          lessonIndex={index}
          chunks={chunks}
        />
      )}
      {lesson.status === "done" &&
        (lesson.quizStatus === "error" || lesson.quizStatus === "stopped") && (
          <div className="mt-6 flex items-center justify-between gap-4 rounded-lg bg-zinc-50 px-4 py-3 text-sm text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
            <span>
              {lesson.quizStatus === "error"
                ? (lesson.quizError ?? "Couldn't create the quiz.")
                : "Quiz not created yet."}
            </span>
            {onRetryQuiz && (
              <button
                type="button"
                onClick={onRetryQuiz}
                className="shrink-0 rounded-md border border-current px-3 py-1 font-medium hover:opacity-80 focus-visible:ring-2 focus-visible:ring-current focus-visible:outline-none"
              >
                {lesson.quizStatus === "error" ? "Retry quiz" : "Create quiz"}
              </button>
            )}
          </div>
        )}
      {lesson.status === "done" && (
        <footer className="mt-6 flex flex-col items-start gap-3 border-t border-zinc-200 pt-4 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800">
          <CheckLinks title={lesson.title} topic={topic} />
          <ReportProblem
            courseTopic={topic}
            lessonIndex={index}
            usedNotes={chunks.length > 0}
          />
        </footer>
      )}
    </article>
  );
}
