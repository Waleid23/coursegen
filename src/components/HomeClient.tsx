"use client";

import { useEffect, useRef, useState } from "react";
import { CourseView } from "@/components/CourseView";
import type { LessonState } from "@/components/LessonCard";
import { MyCourses } from "@/components/MyCourses";
import { ShareButton } from "@/components/ShareButton";
import { StatusBanner } from "@/components/StatusBanner";
import { HeroDecor } from "@/components/Decor";
import { SiteBar } from "@/components/SiteBar";
import { TopicForm } from "@/components/TopicForm";
import {
  ApiCallError,
  fetchOutline,
  fetchQuiz,
  isAbortError,
  streamLesson,
} from "@/lib/client/api";
import { chunkNotes, type NoteChunk, validateCitations } from "@/lib/notes";
import {
  Course,
  type LessonRequest,
  type Outline,
  type OutlineResponse,
} from "@/lib/schemas";
import { saveCourse } from "@/lib/storage";
import { validateLesson } from "@/lib/validate";

/** What the course is built from. */
type CourseInput = { topic: string; notes: string; chunks: NoteChunk[] };

const EMPTY_INPUT: CourseInput = { topic: "", notes: "", chunks: [] };

type Phase = "idle" | "outline" | "lessons" | "done" | "stopped" | "error";
type Notice = {
  kind: "warning" | "error";
  message: string;
  action?: "retry_outline" | "resume";
};

/** If no text arrives by now, the server is probably retrying. */
const SLOW_HINT_MS = 9_000;

const RATE_LIMIT_MESSAGE = "Our free AI quota is busy — try again in a minute.";

/** Short rate limits are waited out automatically (with a countdown). */
const MAX_AUTO_WAIT_S = 60;
const MAX_AUTO_WAITS = 3;
const DEFAULT_RATE_LIMIT_WAIT_S = 30;

function isRateLimit(error: unknown): boolean {
  return error instanceof ApiCallError && error.code === "rate_limited";
}

/** "3:42 PM" in the visitor's own time zone. */
function formatTime(ms: number): string {
  return new Date(ms).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

function toNotice(error: unknown): Notice {
  if (error instanceof ApiCallError) {
    switch (error.code) {
      case "rate_limited":
        return { kind: "warning", message: RATE_LIMIT_MESSAGE };
      case "too_many_requests":
        return {
          kind: "warning",
          message: error.resetAt
            ? `${error.message} You can build another at ${formatTime(error.resetAt)}.`
            : error.message,
        };
      case "topic_rejected":
      case "invalid_input":
      case "payload_too_large":
        return { kind: "error", message: error.message };
      default:
        return {
          kind: "error",
          message: error.message,
          action: "retry_outline",
        };
    }
  }
  return {
    kind: "error",
    message: "Something went wrong. Please try again.",
    action: "retry_outline",
  };
}

function lessonError(error: unknown): string {
  if (error instanceof ApiCallError) {
    if (error.code === "rate_limited") return RATE_LIMIT_MESSAGE;
    if (error.code === "too_many_requests") return error.message;
    return "Something went wrong with this lesson.";
  }
  return "Something went wrong with this lesson.";
}

type CourseMeta = { id: string; createdAt: string; shareId?: string };

export function HomeClient({ shareEnabled }: { shareEnabled: boolean }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [meta, setMeta] = useState<CourseMeta | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [input, setInput] = useState<CourseInput>(EMPTY_INPUT);
  const [outline, setOutline] = useState<Outline | null>(null);
  const [lessons, setLessons] = useState<LessonState[]>([]);
  const [current, setCurrent] = useState(0);
  const [slow, setSlow] = useState(false);
  const [waitLeft, setWaitLeft] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  // Latest lessons, for async code that runs after a click (avoids stale state).
  const lessonsRef = useRef<LessonState[]>([]);
  useEffect(() => {
    lessonsRef.current = lessons;
  }, [lessons]);

  const busy = phase === "outline" || phase === "lessons";
  const allLessonsDone =
    lessons.length > 0 && lessons.every((l) => l.status === "done");

  /** The current course in its saved form, once every lesson is written. */
  function currentCourse(): Course | null {
    if (!outline || !meta || !allLessonsDone) return null;
    const parsed = Course.safeParse({
      id: meta.id,
      topic: input.topic,
      createdAt: meta.createdAt,
      usedNotes: input.chunks.length > 0,
      outline,
      lessons: lessons.map((l) => ({
        title: l.title,
        markdown: l.markdown,
        quiz: l.quiz,
        quizFlagged: l.quizFlagged,
      })),
      noteChunks: input.chunks.length ? input.chunks : undefined,
      notes: input.notes || undefined,
      shareId: meta.shareId,
    });
    return parsed.success ? parsed.data : null;
  }
  const course = phase === "done" ? currentCourse() : null;

  // Save finished courses to this browser ("My courses").
  useEffect(() => {
    if (course) saveCourse(course);
    // `course` is rebuilt every render; save when its content changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, lessons, meta]);

  /** Shows a saved course (no AI calls). */
  function openCourse(saved: Course) {
    abortRef.current?.abort();
    setNotice(null);
    setInput({
      topic: saved.topic,
      notes: saved.notes ?? "",
      chunks: saved.noteChunks ?? [],
    });
    setOutline(saved.outline);
    setMeta({
      id: saved.id,
      createdAt: saved.createdAt,
      shareId: saved.shareId,
    });
    setLessons(
      saved.lessons.map((l, i) => ({
        title: l.title,
        goal: saved.outline.lessons[i]?.goal ?? "",
        markdown: l.markdown,
        status: "done",
        quizStatus: l.quiz ? "done" : "error",
        quiz: l.quiz,
        quizFlagged: l.quizFlagged,
        quizError: l.quiz ? undefined : "This course was saved without a quiz.",
      })),
    );
    setPhase("done");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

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
    input: CourseInput,
    signal: AbortSignal,
    userRetry: boolean,
  ): Promise<string> {
    const base = {
      topic: input.topic,
      notes: input.notes || undefined,
      outline: plan,
      lessonIndex: index,
    };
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
      if (validateLesson(first).ok) return finishLesson(index, first, input);
      reason = "validation";
    } catch (error) {
      if (!(error instanceof ApiCallError && error.code === "cut_off")) {
        throw error;
      }
      reason = "cut_off";
    }

    updateLesson(index, { status: "improving", markdown: "" });
    let final: string;
    try {
      final = await streamInto(index, { ...base, regenerate: reason }, signal);
    } catch (error) {
      // Keep the first (imperfect but complete) version rather than nothing.
      if (isAbortError(error) || first === null) throw error;
      final = first;
    }
    return finishLesson(index, final, input);
  }

  /** Saves the final text with invented citations removed. */
  function finishLesson(index: number, text: string, input: CourseInput) {
    const clean = input.chunks.length
      ? validateCitations(text, new Set(input.chunks.map((c) => c.id))).text
      : text;
    updateLesson(index, { status: "done", markdown: clean });
    return clean;
  }

  /** Creates the verified practice quiz for a finished lesson. */
  async function generateQuiz(
    index: number,
    plan: Outline,
    input: CourseInput,
    markdown: string,
    signal: AbortSignal,
  ): Promise<void> {
    updateLesson(index, {
      quizStatus: "loading",
      quiz: undefined,
      quizFlagged: undefined,
      quizError: undefined,
    });
    // Send only the note chunks this lesson actually cited.
    const cited = input.chunks.length
      ? validateCitations(markdown, new Set(input.chunks.map((c) => c.id))).used
      : [];
    const noteChunks = input.chunks
      .filter((c) => cited.includes(c.id))
      .slice(0, 8);
    const { quiz, flagged } = await fetchQuiz(
      {
        topic: input.topic,
        lessonTitle: plan.lessons[index].title,
        lessonMarkdown: markdown,
        ...(noteChunks.length ? { noteChunks } : {}),
      },
      signal,
    );
    updateLesson(index, { quizStatus: "done", quiz, quizFlagged: flagged });
  }

  /** Counts down `seconds` in the status bar. Rejects if the user stops. */
  async function waitWithCountdown(seconds: number, signal: AbortSignal) {
    for (let left = seconds; left > 0; left--) {
      setWaitLeft(left);
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(resolve, 1000);
        signal.addEventListener(
          "abort",
          () => {
            clearTimeout(timer);
            reject(new DOMException("Stopped", "AbortError"));
          },
          { once: true },
        );
      });
    }
    setWaitLeft(null);
  }

  /**
   * Runs tasks one at a time, in order (protects the free-tier rate limit).
   * Each task writes the lesson (unless `lesson` is false) and then its quiz.
   * When the free quota is briefly exhausted, waits and continues on its own.
   */
  async function runTasks(
    tasks: Array<{ index: number; lesson: boolean }>,
    plan: Outline,
    input: CourseInput,
    userRetry = false,
  ) {
    const controller = new AbortController();
    const signal = controller.signal;
    abortRef.current = controller;
    setNotice(null);
    setPhase("lessons");
    let autoWaits = 0;

    /** True if we waited out a short rate limit and should redo the step. */
    async function waitIfRateLimited(error: unknown): Promise<boolean> {
      if (!(error instanceof ApiCallError && error.code === "rate_limited")) {
        return false;
      }
      const seconds = error.retryAfterSeconds ?? DEFAULT_RATE_LIMIT_WAIT_S;
      if (autoWaits < MAX_AUTO_WAITS && seconds <= MAX_AUTO_WAIT_S) {
        autoWaits++;
        await waitWithCountdown(seconds + 1, signal);
        return true;
      }
      // Long wait or repeated limits: stop and let the user try later.
      setNotice({
        kind: "warning",
        message: RATE_LIMIT_MESSAGE,
        action: "resume",
      });
      setPhase("stopped");
      return false;
    }

    /** Visitor hit the app's hourly limit: stop and explain. */
    function stopsTheRun(error: unknown): boolean {
      if (isRateLimit(error)) return true; // notice already set
      if (error instanceof ApiCallError && error.code === "too_many_requests") {
        setNotice({ ...toNotice(error), action: "resume" });
        setPhase("stopped");
        return true;
      }
      return false;
    }

    try {
      for (const task of tasks) {
        const i = task.index;
        setCurrent(i);
        let needLesson = task.lesson;
        let markdown = lessonsRef.current[i]?.markdown ?? "";

        for (;;) {
          if (needLesson) {
            try {
              markdown = await generateLesson(
                i,
                plan,
                input,
                signal,
                userRetry,
              );
              needLesson = false;
            } catch (error) {
              if (isAbortError(error)) throw error;
              if (await waitIfRateLimited(error)) continue;
              updateLesson(i, { status: "error", error: lessonError(error) });
              if (stopsTheRun(error)) return;
              break; // no lesson text, so no quiz
            }
          }

          try {
            await generateQuiz(i, plan, input, markdown, signal);
          } catch (error) {
            if (isAbortError(error)) throw error;
            if (await waitIfRateLimited(error)) continue;
            updateLesson(i, {
              quizStatus: "error",
              quizError: isRateLimit(error)
                ? RATE_LIMIT_MESSAGE
                : "Couldn't create the quiz.",
            });
            if (stopsTheRun(error)) return;
          }
          break;
        }
      }
      setPhase("done");
    } catch (error) {
      if (!isAbortError(error)) throw error;
      // User pressed Stop: mark whatever was in progress.
      setWaitLeft(null);
      setLessons((prev) =>
        prev.map((l) =>
          l.status === "streaming" || l.status === "improving"
            ? { ...l, status: "stopped" }
            : l.quizStatus === "loading"
              ? { ...l, quizStatus: "stopped" }
              : l,
        ),
      );
      setPhase("stopped");
    }
  }

  async function buildCourse(newTopic: string, newNotes: string) {
    const newInput: CourseInput = {
      topic: newTopic,
      notes: newNotes,
      chunks: chunkNotes(newNotes),
    };
    const controller = new AbortController();
    abortRef.current = controller;
    setInput(newInput);
    setMeta({ id: crypto.randomUUID(), createdAt: new Date().toISOString() });
    setNotice(null);
    setOutline(null);
    setLessons([]);
    setPhase("outline");

    let plan: Outline;
    let cachedLessons: OutlineResponse["cachedLessons"];
    try {
      ({ outline: plan, cachedLessons } = await fetchOutline(
        newTopic,
        newNotes,
        controller.signal,
      ));
    } catch (error) {
      if (isAbortError(error)) {
        setPhase("idle");
        return;
      }
      setNotice(toNotice(error));
      setPhase("error");
      return;
    }

    setOutline(plan);

    // Whole course was cached: show it instantly, no streaming needed.
    if (cachedLessons && cachedLessons.length === plan.lessons.length) {
      setLessons(
        plan.lessons.map((l, i) => ({
          title: l.title,
          goal: l.goal,
          markdown: cachedLessons[i].markdown,
          status: "done",
          quizStatus: "done",
          quiz: cachedLessons[i].quiz,
          quizFlagged: cachedLessons[i].quizFlagged,
        })),
      );
      setPhase("done");
      return;
    }

    setLessons(
      plan.lessons.map((l) => ({
        title: l.title,
        goal: l.goal,
        markdown: "",
        status: "pending",
        quizStatus: "none",
      })),
    );
    await runTasks(
      plan.lessons.map((_, i) => ({ index: i, lesson: true })),
      plan,
      newInput,
    );
  }

  function retryLesson(index: number) {
    if (outline) void runTasks([{ index, lesson: true }], outline, input, true);
  }

  function retryQuiz(index: number) {
    if (outline) void runTasks([{ index, lesson: false }], outline, input);
  }

  /** Everything not finished yet: lessons to write, and quizzes to create. */
  function unfinishedTasks() {
    return lessons.flatMap((l, index) =>
      l.status !== "done"
        ? [{ index, lesson: true }]
        : l.quizStatus !== "done"
          ? [{ index, lesson: false }]
          : [],
    );
  }

  function resume() {
    const tasks = unfinishedTasks();
    if (outline && tasks.length) void runTasks(tasks, outline, input, true);
  }

  function stop() {
    abortRef.current?.abort();
  }

  const unfinishedCount = unfinishedTasks().length;
  const currentLesson = lessons[current];
  const statusText =
    phase === "outline"
      ? "Planning your course…"
      : waitLeft !== null
        ? `Free AI quota is busy — continuing in ${waitLeft}s…`
        : slow
          ? "Taking longer than usual — retrying…"
          : currentLesson?.status === "improving"
            ? `Improving lesson ${current + 1}…`
            : currentLesson?.quizStatus === "loading"
              ? `Creating quiz for lesson ${current + 1} of ${lessons.length}…`
              : `Writing lesson ${current + 1} of ${lessons.length}…`;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 pt-5 pb-16">
      <SiteBar />

      <div className="relative mx-auto flex w-full max-w-3xl flex-col gap-8">
        <HeroDecor />
        <header className="flex flex-col gap-4 pt-6 sm:pt-10">
          <h1 className="font-display text-3xl font-medium tracking-tight sm:text-5xl">
            Ask about anything.
            <br />
            <span className="text-gold">Leave knowing something.</span>
          </h1>
        </header>

        <TopicForm disabled={busy} onSubmit={buildCourse} />

        {!busy && (
          <MyCourses
            currentId={outline ? (meta?.id ?? null) : null}
            disabled={busy}
            onOpen={openCourse}
          />
        )}
      </div>

      {busy && (
        <div className="sticky top-3 z-10 mx-auto flex w-full max-w-3xl items-center justify-between gap-4 rounded-xl border border-line bg-card/90 py-2 pr-2 pl-4 text-sm font-medium shadow-lg shadow-black/5 backdrop-blur">
          <span role="status" className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="inline-block size-2.5 bg-gold animate-ping rounded-full"
            />
            {statusText}
          </span>
          <button
            type="button"
            onClick={stop}
            className="rounded-lg border border-line shadow-sm px-3 py-1 hover:bg-paper focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none"
          >
            Stop
          </button>
        </div>
      )}

      {notice && (
        <div className="mx-auto w-full max-w-3xl">
          <StatusBanner
            kind={notice.kind}
            message={notice.message}
            action={
              notice.action === "retry_outline"
                ? {
                    label: "Retry",
                    onClick: () => void buildCourse(input.topic, input.notes),
                  }
                : notice.action === "resume"
                  ? { label: "Try again", onClick: resume }
                  : undefined
            }
          />
        </div>
      )}

      {phase === "stopped" && !notice && unfinishedCount > 0 && (
        <div className="mx-auto w-full max-w-3xl">
          <StatusBanner
            kind="info"
            message={`Generation stopped. ${unfinishedCount} step${unfinishedCount === 1 ? "" : "s"} unfinished.`}
            action={{ label: "Resume", onClick: resume }}
          />
        </div>
      )}

      {outline && (
        <CourseView
          key={meta?.id ?? outline.courseTitle}
          outline={outline}
          lessons={lessons}
          chunks={input.chunks}
          topic={input.topic}
          actions={
            shareEnabled && course ? (
              <ShareButton
                course={course}
                onShared={(shareId) =>
                  setMeta((m) => (m ? { ...m, shareId } : m))
                }
              />
            ) : undefined
          }
          onRetryLesson={busy ? undefined : retryLesson}
          onRetryQuiz={busy ? undefined : retryQuiz}
        />
      )}
    </main>
  );
}
