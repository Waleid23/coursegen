import { CheckLinks } from "@/components/CheckLinks";
import { lessonColor } from "@/components/lessonColors";
import { LessonMarkdown } from "@/components/LessonMarkdown";
import { Quiz, type QuizAnswers, emptyAnswers } from "@/components/Quiz";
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
  /** Number of lessons in the course. */
  total: number;
  lesson: LessonState;
  /** The user's note chunks (empty if no notes), for citation chips. */
  chunks: NoteChunk[];
  /** Course topic, for the "Check this topic" links and reports. */
  topic: string;
  /** Shown on failed/stopped lessons when no other generation is running. */
  onRetry?: () => void;
  /** Shown when the quiz failed or was stopped and nothing else is running. */
  onRetryQuiz?: () => void;
  /** Quiz answers, kept by the course so they survive switching lessons. */
  quizAnswers?: QuizAnswers;
  onQuizAnswersChange: (answers: QuizAnswers) => void;
};

export function LessonCard({
  index,
  total,
  lesson,
  chunks,
  topic,
  onRetry,
  onRetryQuiz,
  quizAnswers,
  onQuizAnswersChange,
}: Props) {
  const label = statusLabel[lesson.status];
  const color = lessonColor(index);
  const canRetry =
    onRetry && (lesson.status === "error" || lesson.status === "stopped");

  return (
    <article
      className="animate-rise rounded-[1.75rem] border border-line bg-card p-5 shadow-xl shadow-black/5 sm:p-8"
      aria-busy={lesson.status === "streaming" || lesson.status === "improving"}
    >
      <header className="flex items-start justify-between gap-4">
        <div>
          <p
            className={`font-display text-sm font-semibold tracking-wide uppercase ${color.text}`}
          >
            Lesson {index + 1} of {total}
          </p>
          <h3 className="mt-1 font-display text-2xl font-semibold tracking-tight sm:text-3xl">
            {lesson.title}
          </h3>
          <p className="mt-2 text-muted">{lesson.goal}</p>
        </div>
        {label && (
          <span className="shrink-0 rounded-lg bg-paper px-3 py-1 text-xs font-medium text-muted">
            {label}
          </span>
        )}
      </header>

      {lesson.status === "improving" && !lesson.markdown && (
        <p className="mt-4 text-sm text-muted">Improving this lesson…</p>
      )}

      {lesson.markdown && (
        <div className="prose prose-zinc dark:prose-invert prose-headings:font-display prose-headings:tracking-tight prose-strong:text-ink prose-a:text-gold-ink mt-6 max-w-none">
          <LessonMarkdown markdown={lesson.markdown} chunks={chunks} />
        </div>
      )}

      {(lesson.status === "error" || canRetry) && (
        <div className="mt-4 flex items-center justify-between gap-4 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
          <span>
            {lesson.status === "error"
              ? (lesson.error ?? "Something went wrong.")
              : "This lesson was stopped before it finished."}
          </span>
          {canRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="shrink-0 rounded-lg border border-current px-3 py-1 font-medium hover:opacity-80 focus-visible:ring-2 focus-visible:ring-current focus-visible:outline-none"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {lesson.status === "done" && lesson.quizStatus === "loading" && (
        <p
          role="status"
          className="mt-8 flex items-center gap-2.5 rounded-2xl bg-paper px-4 py-3 text-sm text-muted"
        >
          <span
            aria-hidden="true"
            className="size-2 shrink-0 animate-ping rounded-full bg-gold"
          />
          Creating practice quiz and double-checking the answers…
        </p>
      )}
      {lesson.quiz && lesson.quizStatus === "done" && (
        <Quiz
          key={lesson.quiz.questions[0]?.question}
          quiz={lesson.quiz}
          lessonIndex={index}
          chunks={chunks}
          answers={quizAnswers ?? emptyAnswers(lesson.quiz)}
          onAnswersChange={onQuizAnswersChange}
        />
      )}
      {lesson.status === "done" &&
        (lesson.quizStatus === "error" || lesson.quizStatus === "stopped") && (
          <div className="mt-8 flex items-center justify-between gap-4 rounded-2xl bg-paper px-4 py-3 text-sm text-muted">
            <span>
              {lesson.quizStatus === "error"
                ? (lesson.quizError ?? "Couldn't create the quiz.")
                : "Quiz not created yet."}
            </span>
            {onRetryQuiz && (
              <button
                type="button"
                onClick={onRetryQuiz}
                className="shrink-0 rounded-lg border border-current px-3 py-1 font-medium hover:opacity-80 focus-visible:ring-2 focus-visible:ring-current focus-visible:outline-none"
              >
                {lesson.quizStatus === "error" ? "Retry quiz" : "Create quiz"}
              </button>
            )}
          </div>
        )}
      {lesson.status === "done" && (
        <footer className="mt-8 flex flex-col items-start gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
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
