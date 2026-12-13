import type { Outline } from "@/lib/schemas";

export function CourseView({ outline }: { outline: Outline }) {
  return (
    <section className="flex flex-col gap-4">
      <header>
        <h2 className="text-2xl font-semibold">{outline.courseTitle}</h2>
        <p className="mt-1 text-zinc-600 dark:text-zinc-400">
          {outline.summary}
        </p>
      </header>
      <ol className="flex flex-col gap-3">
        {outline.lessons.map((lesson, i) => (
          <li
            key={i}
            className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800"
          >
            <p className="font-medium">
              Lesson {i + 1}: {lesson.title}
            </p>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              {lesson.goal}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
