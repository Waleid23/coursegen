/** Small note at the top of every course. Wording depends on whether notes were used. */
export function AccuracyNotice({ usedNotes }: { usedNotes: boolean }) {
  return (
    <aside
      aria-label="Accuracy notice"
      className="flex items-start gap-1.5 text-xs text-muted"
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
