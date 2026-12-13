/** Accent styles for the lesson path and lesson cards (one calm gold accent). */
const GOLD = {
  dot: "bg-gold text-on-gold",
  text: "text-gold-ink",
  ring: "ring-gold-line",
} as const;

export function lessonColor(index: number): typeof GOLD {
  void index; // every lesson shares the gold accent
  return GOLD;
}
