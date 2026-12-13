"use client";

import { useState } from "react";
import { CourseView } from "@/components/CourseView";
import { StatusBanner } from "@/components/StatusBanner";
import { TopicForm } from "@/components/TopicForm";
import { type ApiError, Outline } from "@/lib/schemas";

type State =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "done"; outline: Outline };

export default function Home() {
  const [state, setState] = useState<State>({ status: "idle" });

  async function buildCourse(topic: string) {
    setState({ status: "loading" });
    try {
      const res = await fetch("/api/outline", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic }),
      });
      const data: unknown = await res.json();
      if (!res.ok) {
        const message =
          (data as Partial<ApiError>).error ?? "Something went wrong.";
        setState({ status: "error", message });
        return;
      }
      setState({ status: "done", outline: Outline.parse(data) });
    } catch {
      setState({
        status: "error",
        message: "Couldn't reach the server. Check your connection.",
      });
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 py-12">
      <header>
        <h1 className="text-3xl font-bold">CourseCraft</h1>
        <p className="mt-2 text-zinc-600 dark:text-zinc-400">
          Type any topic and get a short beginner course in seconds.
        </p>
      </header>

      <TopicForm disabled={state.status === "loading"} onSubmit={buildCourse} />

      {state.status === "loading" && (
        <StatusBanner kind="info" message="Planning your course…" />
      )}
      {state.status === "error" && (
        <StatusBanner kind="error" message={state.message} />
      )}
      {state.status === "done" && <CourseView outline={state.outline} />}
    </main>
  );
}
