"use client";

import { type ChangeEvent, useId, useState } from "react";
import { NOTES_MAX } from "@/lib/notes";

type Props = {
  value: string;
  onChange: (notes: string) => void;
  disabled: boolean;
};

const ACCEPTED = [".txt", ".md", ".markdown"];

export function NotesInput({ value, onChange, disabled }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const length = value.length;
  const over = length > NOTES_MAX;

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // allow re-picking the same file
    if (!file) return;
    const name = file.name.toLowerCase();
    if (!ACCEPTED.some((ext) => name.endsWith(ext))) {
      setFileError("Please choose a .txt or .md file.");
      return;
    }
    try {
      // Read in the browser: the file itself is never uploaded anywhere.
      const text = await file.text();
      setFileError(null);
      onChange(value ? `${value}\n\n${text}` : text);
    } catch {
      setFileError("Couldn't read that file.");
    }
  }

  if (!open && !value) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={disabled}
        className="self-start text-sm font-medium text-blue-600 hover:underline focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none disabled:opacity-60 dark:text-blue-400"
      >
        + Learn from my notes (optional)
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-end justify-between gap-4">
        <label htmlFor={id} className="text-sm font-medium">
          Your notes or syllabus (optional)
        </label>
        <label className="cursor-pointer text-sm font-medium text-blue-600 hover:underline focus-within:ring-2 focus-within:ring-blue-500 dark:text-blue-400">
          Upload .txt / .md
          <input
            type="file"
            accept={ACCEPTED.join(",")}
            onChange={handleFile}
            disabled={disabled}
            className="sr-only"
          />
        </label>
      </div>
      <textarea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        rows={8}
        placeholder="Paste class notes, a syllabus or an article. Lessons will be based on them, with citations like [N1]."
        aria-invalid={over || undefined}
        aria-describedby={`${id}-count`}
        className="rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900"
      />
      <div
        id={`${id}-count`}
        className="flex justify-between gap-4 text-sm"
        aria-live="polite"
      >
        <span
          className={over ? "text-red-600 dark:text-red-400" : "text-zinc-500"}
        >
          {over
            ? `Too long by ${(length - NOTES_MAX).toLocaleString("en-US")} characters — please shorten your notes.`
            : (fileError ??
              "Stays in your browser except when sent to build this course.")}
        </span>
        <span
          className={`shrink-0 tabular-nums ${over ? "font-semibold text-red-600 dark:text-red-400" : "text-zinc-500"}`}
        >
          {length.toLocaleString("en-US")} / {NOTES_MAX.toLocaleString("en-US")}
        </span>
      </div>
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          disabled={disabled}
          className="self-start text-sm text-zinc-500 hover:underline focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none"
        >
          Clear notes
        </button>
      )}
    </div>
  );
}
