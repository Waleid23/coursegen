import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CourseView } from "@/components/CourseView";
import type { LessonState } from "@/components/LessonCard";
import { loadSharedCourse } from "@/lib/share";

export const metadata: Metadata = {
  title: "Shared course · CourseCraft",
  robots: { index: false }, // shared links are unlisted
};

export default function SharedCoursePage({
  params,
}: PageProps<"/course/[id]">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-12">
      <header className="flex items-center justify-between gap-4">
        <Link
          href="/"
          className="font-display text-brand text-2xl font-extrabold focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:outline-none"
        >
          CourseCraft
        </Link>
        <Link
          href="/"
          className="bg-brand rounded-full px-4 py-2 text-sm font-semibold text-white shadow-md shadow-pink-500/20 hover:opacity-90 focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 focus-visible:ring-offset-paper focus-visible:outline-none"
        >
          Build your own course
        </Link>
      </header>
      <Suspense
        fallback={
          <p role="status" className="text-muted">
            Loading course…
          </p>
        }
      >
        {params.then(({ id }) => (
          <SharedCourse id={id} />
        ))}
      </Suspense>
    </main>
  );
}

async function SharedCourse({ id }: { id: string }) {
  await io(); // a per-request database read follows: never prerender it
  const course = await loadSharedCourse(id);
  if (!course) notFound();

  const lessons: LessonState[] = course.lessons.map((l, i) => ({
    title: l.title,
    goal: course.outline.lessons[i]?.goal ?? "",
    markdown: l.markdown,
    status: "done",
    quizStatus: l.quiz ? "done" : "none",
    quiz: l.quiz,
    quizFlagged: l.quizFlagged,
  }));

  return (
    <>
      <p className="text-sm text-muted">
        Someone shared this course with you. Shared links expire after 30 days.
      </p>
      <CourseView
        outline={course.outline}
        lessons={lessons}
        chunks={course.noteChunks ?? []}
        topic={course.topic}
      />
    </>
  );
}
