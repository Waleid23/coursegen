"use client";

import { type FormEvent, useState } from "react";
import { NotesInput } from "@/components/NotesInput";
import { OutlineRequest, TOPIC_MAX } from "@/lib/schemas";

const EXAMPLE_TOPICS = [
  {
    label: "How stocks work",
    tone: "border border-line bg-card text-ink shadow-sm hover:border-gold",
  },
  {
    label: "Intro to Spanish",
    tone: "border border-line bg-card text-ink shadow-sm hover:border-gold",
  },
  {
    label: "Photosynthesis",
    tone: "border border-line bg-card text-ink shadow-sm hover:border-gold",
  },
];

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
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3">
      <div className="rounded-[1.75rem] border border-line bg-card shadow-[0_8px_30px_rgb(0_0_0/0.06)]">
        <div className="flex flex-col gap-3 p-4 sm:p-5">
          <label htmlFor="topic" className="font-display text-lg font-semibold">
            What do you want to learn?
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="topic"
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Black holes, sourdough, the French Revolution…"
              aria-invalid={error ? true : undefined}
              aria-describedby="topic-help"
              disabled={disabled}
              className="flex-1 rounded-2xl border border-line bg-paper px-4 py-3 text-base outline-none placeholder:text-muted/70 focus-visible:ring-2 focus-visible:ring-gold disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={disabled}
              className="bg-gold text-on-gold rounded-2xl px-6 py-3 font-display font-semibold shadow-lg shadow-black/5 transition hover:-translate-y-0.5 hover:shadow-xl focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none active:translate-y-0 disabled:translate-y-0 disabled:opacity-60"
            >
              {disabled ? "Building…" : "Build my course"}
            </button>
          </div>
          <p
            id="topic-help"
            className={`text-xs ${error ? "text-red-600 dark:text-red-400" : "text-muted"}`}
          >
            {error ?? `${topic.trim().length}/${TOPIC_MAX} characters`}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted">Try one:</span>
        {EXAMPLE_TOPICS.map(({ label, tone }) => (
          <button
            key={label}
            type="button"
            disabled={disabled}
            onClick={() => {
              setTopic(label);
              setError(null);
              onSubmit(label, notes.trim());
            }}
            className={`rounded-lg px-3 py-1.5 font-medium transition hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none disabled:translate-y-0 disabled:opacity-60 ${tone}`}
          >
            {label}
          </button>
        ))}
      </div>
      <NotesInput value={notes} onChange={setNotes} disabled={disabled} />
    </form>
  );
}
