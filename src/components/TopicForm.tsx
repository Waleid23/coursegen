"use client";

import { type FormEvent, useState } from "react";
import { NotesInput } from "@/components/NotesInput";
import { OutlineRequest, TOPIC_MAX } from "@/lib/schemas";

const EXAMPLE_TOPICS = [
  {
    label: "How stocks work",
    emoji: "📈",
    tone: "bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-200",
  },
  {
    label: "Intro to Spanish",
    emoji: "💬",
    tone: "bg-pink-100 text-pink-800 dark:bg-pink-500/15 dark:text-pink-200",
  },
  {
    label: "Photosynthesis",
    emoji: "🌱",
    tone: "bg-orange-100 text-orange-800 dark:bg-orange-500/15 dark:text-orange-200",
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
      <div className="bg-brand rounded-[1.75rem] p-[2px] shadow-xl shadow-pink-500/10">
        <div className="flex flex-col gap-3 rounded-[calc(1.75rem-2px)] bg-card p-4 sm:p-5">
          <label htmlFor="topic" className="font-display text-lg font-bold">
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
              className="flex-1 rounded-2xl border border-line bg-paper px-4 py-3 text-base outline-none placeholder:text-muted/70 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={disabled}
              className="bg-brand rounded-2xl px-6 py-3 font-display font-bold text-white shadow-lg shadow-pink-500/25 transition hover:-translate-y-0.5 hover:shadow-xl focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none active:translate-y-0 disabled:translate-y-0 disabled:opacity-60"
            >
              {disabled ? "Building…" : "Build my course ✦"}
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
        {EXAMPLE_TOPICS.map(({ label, emoji, tone }) => (
          <button
            key={label}
            type="button"
            disabled={disabled}
            onClick={() => {
              setTopic(label);
              setError(null);
              onSubmit(label, notes.trim());
            }}
            className={`rounded-full px-3 py-1.5 font-medium transition hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:outline-none disabled:translate-y-0 disabled:opacity-60 ${tone}`}
          >
            <span aria-hidden="true">{emoji}</span> {label}
          </button>
        ))}
      </div>
      <NotesInput value={notes} onChange={setNotes} disabled={disabled} />
    </form>
  );
}
