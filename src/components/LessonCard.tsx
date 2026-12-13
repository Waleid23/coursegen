import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export type LessonStatus =
  "pending" | "streaming" | "done" | "stopped" | "error";

export type LessonState = {
  title: string;
  goal: string;
  markdown: string;
  status: LessonStatus;
  error?: string;
};

const statusLabel: Record<LessonStatus, string | null> = {
  pending: "Waiting…",
  streaming: "Writing…",
  done: null,
  stopped: "Stopped",
  error: "Failed",
};

type Props = { index: number; lesson: LessonState };

export function LessonCard({ index, lesson }: Props) {
  const label = statusLabel[lesson.status];
  return (
    <article
      className="rounded-xl border border-zinc-200 p-5 dark:border-zinc-800"
      aria-busy={lesson.status === "streaming"}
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

      {lesson.markdown && (
        <div className="prose prose-zinc dark:prose-invert mt-4 max-w-none">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>
            {lesson.markdown}
          </ReactMarkdown>
        </div>
      )}

      {lesson.status === "error" && lesson.error && (
        <p className="mt-3 text-sm text-red-600 dark:text-red-400">
          {lesson.error}
        </p>
      )}
    </article>
  );
}
