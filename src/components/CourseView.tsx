import { LessonCard, type LessonState } from "@/components/LessonCard";
import type { Outline } from "@/lib/schemas";

type Props = {
  outline: Outline;
  lessons: LessonState[];
  /** Undefined while a generation is running (retry disabled). */
  onRetryLesson?: (index: number) => void;
  onRetryQuiz?: (index: number) => void;
};

export function CourseView({
  outline,
  lessons,
  onRetryLesson,
  onRetryQuiz,
}: Props) {
  return (
    <section className="flex flex-col gap-6">
      <header>
        <h2 className="text-2xl font-semibold">{outline.courseTitle}</h2>
        <p className="mt-1 text-zinc-600 dark:text-zinc-400">
          {outline.summary}
        </p>
      </header>
      {lessons.map((lesson, i) => (
        <LessonCard
          key={i}
          index={i}
          lesson={lesson}
          onRetry={onRetryLesson ? () => onRetryLesson(i) : undefined}
          onRetryQuiz={onRetryQuiz ? () => onRetryQuiz(i) : undefined}
        />
      ))}
    </section>
  );
}
