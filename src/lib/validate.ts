/**
 * Lesson quality checks, run after a lesson finishes streaming.
 * Shared by the server (metrics) and the client (decides to regenerate).
 */

// The prompt asks for 300-600 words; allow some slack so a lesson that's a
// little short or long isn't thrown away.
export const LESSON_MIN_WORDS = 250;
export const LESSON_MAX_WORDS = 750;

export type LessonValidation = {
  ok: boolean;
  wordCount: number;
  problems: string[];
};

export function countWords(markdown: string): number {
  const text = markdown.replace(/[#*_`>|-]/g, " ").trim();
  return text ? text.split(/\s+/).length : 0;
}

export function validateLesson(markdown: string): LessonValidation {
  const wordCount = countWords(markdown);
  const problems: string[] = [];

  if (wordCount < LESSON_MIN_WORDS) problems.push("too_short");
  if (wordCount > LESSON_MAX_WORDS) problems.push("too_long");
  if (!/^##\s+\S/m.test(markdown)) problems.push("no_subheading");
  if (!/key takeaways/i.test(markdown)) problems.push("no_key_takeaways");

  return { ok: problems.length === 0, wordCount, problems };
}
