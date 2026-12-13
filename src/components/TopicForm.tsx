"use client";

import { type FormEvent, useState } from "react";
import { NotesInput } from "@/components/NotesInput";
import { OutlineRequest, TOPIC_MAX } from "@/lib/schemas";

type Props = {
  disabled: boolean;
  onSubmit: (topic: string, notes: string) => void;
};

export function TopicForm({ disabled, onSubmit }: Props) {
  const [topic, setTopic] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Same Zod schema the server uses.
    const parsed = OutlineRequest.safeParse({ topic, notes });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid topic.");
      return;
    }
    setError(null);
    onSubmit(parsed.data.topic, notes.trim());
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-2">
      <label htmlFor="topic" className="text-sm font-medium">
        What do you want to learn?
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="topic"
          type="text"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="e.g. how stocks work"
          aria-invalid={error ? true : undefined}
          aria-describedby="topic-help"
          disabled={disabled}
          className="flex-1 rounded-lg border border-zinc-300 bg-white px-4 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900"
        />
        <button
          type="submit"
          disabled={disabled}
          className="rounded-lg bg-blue-600 px-5 py-2.5 font-medium text-white hover:bg-blue-700 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-60"
        >
          {disabled ? "Building…" : "Build course"}
        </button>
      </div>
      <p
        id="topic-help"
        className={`text-sm ${error ? "text-red-600 dark:text-red-400" : "text-zinc-500"}`}
      >
        {error ?? `${topic.trim().length}/${TOPIC_MAX} characters`}
      </p>
      <NotesInput value={notes} onChange={setNotes} disabled={disabled} />
    </form>
  );
}
