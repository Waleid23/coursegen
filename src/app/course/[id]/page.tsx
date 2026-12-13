import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SiteBar } from "@/components/SiteBar";
import { CourseView } from "@/components/CourseView";
import type { LessonState } from "@/components/LessonCard";
import { loadSharedCourse } from "@/lib/share";

export const metadata: Metadata = {
  title: "Shared course · Baam",
  robots: { index: false }, // shared links are unlisted
};

export default function SharedCoursePage({
  params,
}: PageProps<"/course/[id]">) {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 pt-5 pb-16">
      <SiteBar>
        <Link
          href="/"
          className="rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-on-gold shadow-md shadow-black/5 hover:opacity-90 focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-paper focus-visible:outline-none"
        >
          Ask your own question
        </Link>
      </SiteBar>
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
      <p className="mx-auto w-full max-w-3xl text-sm text-muted">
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
