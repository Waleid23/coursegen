/** Shown at the top of every course. Wording depends on whether notes were used. */
export function AccuracyNotice({ usedNotes }: { usedNotes: boolean }) {
  return (
    <aside
      aria-label="Accuracy notice"
      className="flex gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100"
    >
      <span aria-hidden="true">ⓘ</span>
      <p>
        {usedNotes
          ? "Based on your notes. Sections marked 'General knowledge' came from the AI, so double-check those."
          : "AI-generated — double-check important facts. Try adding your own notes for grounded lessons."}
      </p>
    </aside>
  );
}
