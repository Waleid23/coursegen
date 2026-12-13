"use client";

import { type FormEvent, useId, useState } from "react";
import { REPORT_REASONS, type ReportRequest } from "@/lib/schemas";

type Props = Omit<ReportRequest, "reason">;

type State = "closed" | "open" | "sending" | "sent" | "error";

/** "Report a problem" button with a small reason picker. */
export function ReportProblem(props: Props) {
  const [state, setState] = useState<State>("closed");
  const [reason, setReason] = useState<ReportRequest["reason"]>(
    REPORT_REASONS[0],
  );
  const groupId = useId();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState("sending");
    try {
      const res = await fetch("/api/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...props, reason } satisfies ReportRequest),
      });
      setState(res.ok ? "sent" : "error");
    } catch {
      setState("error");
    }
  }

  if (state === "sent") {
    return (
      <p role="status" className="text-sm text-zinc-600 dark:text-zinc-400">
        Thanks — your report was sent.
      </p>
    );
  }

  if (state === "closed") {
    return (
      <button
        type="button"
        onClick={() => setState("open")}
        className="text-sm text-zinc-500 underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none"
      >
        Report a problem
      </button>
    );
  }

  return (
    <form
      onSubmit={submit}
      className="flex w-full flex-col gap-2 rounded-lg border border-zinc-200 p-3 text-sm dark:border-zinc-800"
    >
      <fieldset aria-labelledby={groupId} className="flex flex-col gap-1.5">
        <legend id={groupId} className="mb-1 font-medium">
          What&apos;s wrong with this lesson?
        </legend>
        {REPORT_REASONS.map((r) => (
          <label key={r} className="flex items-center gap-2">
            <input
              type="radio"
              name={`${groupId}-reason`}
              value={r}
              checked={reason === r}
              onChange={() => setReason(r)}
              className="focus-visible:ring-2 focus-visible:ring-blue-500"
            />
            {r}
          </label>
        ))}
      </fieldset>
      {state === "error" && (
        <p role="alert" className="text-red-600 dark:text-red-400">
          Couldn&apos;t send the report. Please try again.
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={state === "sending"}
          className="rounded-md bg-zinc-800 px-3 py-1 font-medium text-white hover:bg-zinc-700 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-950 focus-visible:outline-none disabled:opacity-60 dark:bg-zinc-200 dark:text-zinc-900 dark:hover:bg-zinc-300"
        >
          {state === "sending" ? "Sending…" : "Send report"}
        </button>
        <button
          type="button"
          onClick={() => setState("closed")}
          className="rounded-md px-3 py-1 text-zinc-600 hover:bg-zinc-100 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none dark:text-zinc-400 dark:hover:bg-zinc-800"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
