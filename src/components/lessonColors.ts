/** One playful color per lesson, used by the lesson path and the lesson card. */
export const LESSON_COLORS = [
  {
    dot: "bg-violet-500",
    text: "text-violet-700 dark:text-violet-300",
    ring: "ring-violet-500/30",
  },
  {
    dot: "bg-pink-500",
    text: "text-pink-700 dark:text-pink-300",
    ring: "ring-pink-500/30",
  },
  {
    dot: "bg-orange-500",
    text: "text-orange-700 dark:text-orange-300",
    ring: "ring-orange-500/30",
  },
  {
    dot: "bg-teal-500",
    text: "text-teal-700 dark:text-teal-300",
    ring: "ring-teal-500/30",
  },
  {
    dot: "bg-sky-500",
    text: "text-sky-700 dark:text-sky-300",
    ring: "ring-sky-500/30",
  },
] as const;

export function lessonColor(index: number) {
  return LESSON_COLORS[index % LESSON_COLORS.length];
}
