"use client";

import { useState } from "react";
import type { ApiError, Course, ShareRequest } from "@/lib/schemas";

type Props = {
  course: Course;
  onShared: (shareId: string) => void;
};

type State =
  { kind: "idle" } | { kind: "sharing" } | { kind: "error"; message: string };

const NOTES_WARNING =
  "This course was built from your notes. Sharing it lets anyone with the link see the parts of your notes it quotes. Share anyway?";

/** Creates a 30-day share link (only shown when the server supports it). */
export function ShareButton({ course, onShared }: Props) {
  const [state, setState] = useState<State>({ kind: "idle" });
  const [copied, setCopied] = useState(false);
  const url = course.shareId
    ? `${window.location.origin}/course/${course.shareId}`
    : null;

  async function share() {
    const confirmNotes = course.usedNotes
      ? window.confirm(NOTES_WARNING)
      : false;
    if (course.usedNotes && !confirmNotes) return;

    setState({ kind: "sharing" });
    try {
      // Full notes text never leaves the browser; the server keeps only
      // the cited chunks.
      const { notes: _private, ...shareable } = course;
      void _private;
      const res = await fetch("/api/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          course: shareable,
          confirmNotes,
        } satisfies ShareRequest),
      });
      const data = (await res.json()) as Partial<ApiError> & { id?: string };
      if (!res.ok || !data.id) {
        setState({
          kind: "error",
          message: data.error ?? "Couldn't create a share link.",
        });
        return;
      }
      setState({ kind: "idle" });
      onShared(data.id);
    } catch {
      setState({ kind: "error", message: "Couldn't reach the server." });
    }
  }

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: the link is visible and selectable anyway.
    }
  }

  if (url) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium">Share link:</span>
        <input
          readOnly
          value={url}
          onFocus={(e) => e.target.select()}
          aria-label="Share link"
          className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-white px-2 py-1 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-900"
        />
        <button
          type="button"
          onClick={copy}
          className="rounded-md border border-zinc-300 px-3 py-1 font-medium hover:bg-zinc-100 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none dark:border-zinc-700 dark:hover:bg-zinc-800"
        >
          {copied ? "Copied!" : "Copy"}
        </button>
        <span className="w-full text-xs text-zinc-500">
          Anyone with the link can view this course for 30 days.
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <button
        type="button"
        onClick={share}
        disabled={state.kind === "sharing"}
        className="rounded-md border border-zinc-300 px-3 py-1.5 font-medium hover:bg-zinc-100 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none disabled:opacity-60 dark:border-zinc-700 dark:hover:bg-zinc-800"
      >
        {state.kind === "sharing" ? "Creating link…" : "Share"}
      </button>
      {state.kind === "error" && (
        <span role="alert" className="text-red-600 dark:text-red-400">
          {state.message}
        </span>
      )}
    </div>
  );
}
