"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { NoteChunk } from "@/lib/notes";

/** A small [N3] chip; click it to see that chunk of the user's notes. */
export function CitationChip({ chunk }: { chunk: NoteChunk }) {
  const [open, setOpen] = useState(false);
  const popoverId = useId();
  const wrapperRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!wrapperRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <span ref={wrapperRef} className="relative inline-block align-baseline">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={popoverId}
        aria-label={`Source: your notes, chunk ${chunk.id}`}
        className="mx-0.5 rounded bg-blue-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-blue-800 no-underline hover:bg-blue-200 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none dark:bg-blue-900 dark:text-blue-100 dark:hover:bg-blue-800"
      >
        {chunk.id}
      </button>
      {open && (
        <span
          id={popoverId}
          role="dialog"
          aria-label={`Your notes, chunk ${chunk.id}`}
          className="absolute top-full left-1/2 z-20 mt-2 block max-h-64 w-72 -translate-x-1/2 overflow-y-auto rounded-lg border border-zinc-200 bg-white p-3 text-left text-sm leading-relaxed font-normal whitespace-pre-wrap text-zinc-800 shadow-lg sm:w-96 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
        >
          <span className="mb-1 block text-xs font-semibold tracking-wide text-zinc-500 uppercase">
            From your notes · {chunk.id}
          </span>
          {chunk.text}
        </span>
      )}
    </span>
  );
}
