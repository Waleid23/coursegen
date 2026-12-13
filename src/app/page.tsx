"use client";

import { useRef, useState } from "react";
import { CourseView } from "@/components/CourseView";
import type { LessonState } from "@/components/LessonCard";
import { StatusBanner } from "@/components/StatusBanner";
import { TopicForm } from "@/components/TopicForm";
import {
  ApiCallError,
  fetchOutline,
  isAbortError,
  streamLesson,
} from "@/lib/client/api";
import type { Outline } from "@/lib/schemas";

type Phase = "idle" | "outline" | "lessons" | "done" | "stopped" | "error";

function errorMessage(error: unknown): string {
  if (error instanceof ApiCallError) return error.message;
  return "Couldn't reach the server. Check your connection.";
}

export default function Home() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [outline, setOutline] = useState<Outline | null>(null);
  const [lessons, setLessons] = useState<LessonState[]>([]);
  const [current, setCurrent] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  const busy = phase === "outline" || phase === "lessons";

  function updateLesson(index: number, patch: Partial<LessonState>) {
    setLessons((prev) =>
      prev.map((l, i) => (i === index ? { ...l, ...patch } : l)),
    );
  }

  function appendText(index: number, chunk: string) {
    setLessons((prev) =>
      prev.map((l, i) =>
        i === index ? { ...l, markdown: l.markdown + chunk } : l,
      ),
    );
  }

  async function buildCourse(topic: string) {
    const controller = new AbortController();
    abortRef.current = controller;
    setError(null);
    setOutline(null);
    setLessons([]);
    setPhase("outline");

    let plan: Outline;
    try {
      plan = await fetchOutline(topic, controller.signal);
    } catch (err) {
      if (isAbortError(err)) {
        setPhase("idle");
      } else {
        setError(errorMessage(err));
        setPhase("error");
      }
      return;
    }

    setOutline(plan);
    setLessons(
      plan.lessons.map((l) => ({
        title: l.title,
        goal: l.goal,
        markdown: "",
        status: "pending",
      })),
    );
    setPhase("lessons");

    // One lesson at a time, in order — protects the free-tier rate limit.
    for (let i = 0; i < plan.lessons.length; i++) {
      setCurrent(i);
      updateLesson(i, { status: "streaming" });
      try {
        await streamLesson(
          { topic, outline: plan, lessonIndex: i },
          controller.signal,
          (chunk) => appendText(i, chunk),
        );
        updateLesson(i, { status: "done" });
      } catch (err) {
        if (isAbortError(err)) {
          updateLesson(i, { status: "stopped" });
          setPhase("stopped");
          return;
        }
        updateLesson(i, { status: "error", error: errorMessage(err) });
      }
    }
    setPhase("done");
  }

  function stop() {
    abortRef.current?.abort();
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-12">
      <header>
        <h1 className="text-3xl font-bold">CourseCraft</h1>
        <p className="mt-2 text-zinc-600 dark:text-zinc-400">
          Type any topic and get a short beginner course in seconds.
        </p>
      </header>

      <TopicForm disabled={busy} onSubmit={buildCourse} />

      {busy && (
        <div className="sticky top-2 z-10 flex items-center justify-between gap-4 rounded-lg border border-blue-300 bg-blue-50 px-4 py-3 text-sm text-blue-800 shadow-sm dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200">
          <span role="status">
            {phase === "outline"
              ? "Planning your course…"
              : `Writing lesson ${current + 1} of ${lessons.length}…`}
          </span>
          <button
            type="button"
            onClick={stop}
            className="rounded-md border border-blue-400 px-3 py-1 font-medium hover:bg-blue-100 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none dark:hover:bg-blue-900"
          >
            Stop
          </button>
        </div>
      )}
      {phase === "stopped" && (
        <StatusBanner kind="info" message="Generation stopped." />
      )}
      {phase === "error" && error && (
        <StatusBanner kind="error" message={error} />
      )}

      {outline && <CourseView outline={outline} lessons={lessons} />}
    </main>
  );
}
