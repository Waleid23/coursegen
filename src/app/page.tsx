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
import type { LessonRequest, Outline } from "@/lib/schemas";
import { validateLesson } from "@/lib/validate";

type Phase = "idle" | "outline" | "lessons" | "done" | "stopped" | "error";
type Notice = {
  kind: "warning" | "error";
  message: string;
  action?: "retry_outline" | "resume";
};

/** If no text arrives by now, the server is probably retrying. */
const SLOW_HINT_MS = 9_000;

const RATE_LIMIT_MESSAGE = "Our free AI quota is busy — try again in a minute.";

function toNotice(error: unknown): Notice {
  if (error instanceof ApiCallError) {
    if (error.code === "rate_limited") {
      return { kind: "warning", message: RATE_LIMIT_MESSAGE };
    }
    return { kind: "error", message: error.message };
  }
  return { kind: "error", message: "Something went wrong. Please try again." };
}

function lessonError(error: unknown): string {
  if (error instanceof ApiCallError) {
    return error.code === "rate_limited"
      ? RATE_LIMIT_MESSAGE
      : "Something went wrong with this lesson.";
  }
  return "Something went wrong with this lesson.";
}

export default function Home() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [topic, setTopic] = useState("");
  const [outline, setOutline] = useState<Outline | null>(null);
  const [lessons, setLessons] = useState<LessonState[]>([]);
  const [current, setCurrent] = useState(0);
  const [slow, setSlow] = useState(false);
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

  /** Streams one lesson into the UI, showing a hint if it's slow to start. */
  async function streamInto(
    index: number,
    request: LessonRequest,
    signal: AbortSignal,
  ): Promise<string> {
    let gotText = false;
    const timer = setTimeout(() => {
      if (!gotText) setSlow(true);
    }, SLOW_HINT_MS);
    try {
      return await streamLesson(request, signal, (chunk) => {
        if (!gotText) {
          gotText = true;
          setSlow(false);
        }
        appendText(index, chunk);
      });
    } finally {
      clearTimeout(timer);
      setSlow(false);
    }
  }

  /**
   * Generates one lesson. If it fails the quality checks or gets cut off
   * mid-stream, regenerates it once ("Improving this lesson…").
   * Throws on other API errors and on abort.
   */
  async function generateLesson(
    index: number,
    plan: Outline,
    courseTopic: string,
    signal: AbortSignal,
    userRetry: boolean,
  ): Promise<void> {
    const base = { topic: courseTopic, outline: plan, lessonIndex: index };
    updateLesson(index, {
      status: "streaming",
      markdown: "",
      error: undefined,
    });

    let first: string | null = null;
    let reason: "validation" | "cut_off";
    try {
      first = await streamInto(
        index,
        { ...base, regenerate: userRetry ? "user" : undefined },
        signal,
      );
      if (validateLesson(first).ok) {
        updateLesson(index, { status: "done" });
        return;
      }
      reason = "validation";
    } catch (error) {
      if (!(error instanceof ApiCallError && error.code === "cut_off")) {
        throw error;
      }
      reason = "cut_off";
    }

    updateLesson(index, { status: "improving", markdown: "" });
    try {
      await streamInto(index, { ...base, regenerate: reason }, signal);
    } catch (error) {
      // Keep the first (imperfect but complete) version rather than nothing.
      if (isAbortError(error) || first === null) throw error;
      updateLesson(index, { markdown: first });
    }
    updateLesson(index, { status: "done" });
  }

  /** Runs the given lessons one at a time, in order. */
  async function runLessons(
    indices: number[],
    plan: Outline,
    courseTopic: string,
    userRetry = false,
  ) {
    const controller = new AbortController();
    abortRef.current = controller;
    setNotice(null);
    setPhase("lessons");

    for (const i of indices) {
      setCurrent(i);
      try {
        await generateLesson(
          i,
          plan,
          courseTopic,
          controller.signal,
          userRetry,
        );
      } catch (error) {
        if (isAbortError(error)) {
          updateLesson(i, { status: "stopped" });
          setPhase("stopped");
          return;
        }
        updateLesson(i, { status: "error", error: lessonError(error) });
        if (error instanceof ApiCallError && error.code === "rate_limited") {
          // Both models are busy; continuing would just fail too.
          setNotice({
            kind: "warning",
            message: RATE_LIMIT_MESSAGE,
            action: "resume",
          });
          setPhase("stopped");
          return;
        }
      }
    }
    setPhase("done");
  }

  async function buildCourse(newTopic: string) {
    const controller = new AbortController();
    abortRef.current = controller;
    setTopic(newTopic);
    setNotice(null);
    setOutline(null);
    setLessons([]);
    setPhase("outline");

    let plan: Outline;
    try {
      plan = await fetchOutline(newTopic, controller.signal);
    } catch (error) {
      if (isAbortError(error)) {
        setPhase("idle");
        return;
      }
      setNotice({ ...toNotice(error), action: "retry_outline" });
      setPhase("error");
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
    await runLessons(
      plan.lessons.map((_, i) => i),
      plan,
      newTopic,
    );
  }

  function retryLesson(index: number) {
    if (outline) void runLessons([index], outline, topic, true);
  }

  function resume() {
    if (!outline) return;
    const unfinished = lessons
      .map((l, i) => (l.status === "done" ? -1 : i))
      .filter((i) => i >= 0);
    if (unfinished.length) void runLessons(unfinished, outline, topic, true);
  }

  function stop() {
    abortRef.current?.abort();
  }

  const unfinishedCount = lessons.filter((l) => l.status !== "done").length;
  const statusText =
    phase === "outline"
      ? "Planning your course…"
      : slow
        ? "Taking longer than usual — retrying…"
        : lessons[current]?.status === "improving"
          ? `Improving lesson ${current + 1}…`
          : `Writing lesson ${current + 1} of ${lessons.length}…`;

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
          <span role="status">{statusText}</span>
          <button
            type="button"
            onClick={stop}
            className="rounded-md border border-blue-400 px-3 py-1 font-medium hover:bg-blue-100 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none dark:hover:bg-blue-900"
          >
            Stop
          </button>
        </div>
      )}

      {notice && (
        <StatusBanner
          kind={notice.kind}
          message={notice.message}
          action={
            notice.action === "retry_outline"
              ? { label: "Retry", onClick: () => void buildCourse(topic) }
              : notice.action === "resume"
                ? { label: "Try again", onClick: resume }
                : undefined
          }
        />
      )}

      {phase === "stopped" && !notice && unfinishedCount > 0 && (
        <StatusBanner
          kind="info"
          message={`Generation stopped. ${unfinishedCount} lesson${unfinishedCount === 1 ? "" : "s"} unfinished.`}
          action={{ label: "Resume", onClick: resume }}
        />
      )}

      {outline && (
        <CourseView
          outline={outline}
          lessons={lessons}
          onRetryLesson={busy ? undefined : retryLesson}
        />
      )}
    </main>
  );
}
