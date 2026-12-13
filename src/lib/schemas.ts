import { z } from "zod";

export const TOPIC_MIN = 2;
export const TOPIC_MAX = 120;

/** Request body for POST /api/outline. Shared by client and server. */
export const OutlineRequest = z.object({
  topic: z
    .string()
    .trim()
    .min(TOPIC_MIN, `Topic must be at least ${TOPIC_MIN} characters.`)
    .max(TOPIC_MAX, `Topic must be ${TOPIC_MAX} characters or fewer.`),
});
export type OutlineRequest = z.infer<typeof OutlineRequest>;

export const Lesson = z.object({
  title: z.string().min(3).max(80),
  goal: z.string().max(160),
});

export const Outline = z.object({
  courseTitle: z.string().min(3).max(80),
  summary: z.string().max(300),
  lessons: z.array(Lesson).min(3).max(5),
});
export type Outline = z.infer<typeof Outline>;

export const QuizQuestion = z.object({
  question: z.string().min(1),
  options: z
    .array(z.string().min(1))
    .length(4)
    .refine((opts) => new Set(opts).size === opts.length, {
      message: "Options must be distinct.",
    }),
  correctIndex: z.number().int().min(0).max(3),
  explanation: z.string().max(300),
  sourceChunkIds: z.array(z.string()).optional(),
});
export type QuizQuestion = z.infer<typeof QuizQuestion>;

export const Quiz = z.object({ questions: z.array(QuizQuestion).length(3) });
export type Quiz = z.infer<typeof Quiz>;

export const Course = z.object({
  id: z.string(),
  topic: z.string(),
  createdAt: z.string(),
  usedNotes: z.boolean(),
  outline: Outline,
  lessons: z.array(
    z.object({
      title: z.string(),
      markdown: z.string(),
      quiz: Quiz.optional(),
      quizFlagged: z.boolean().optional(),
    }),
  ),
});
export type Course = z.infer<typeof Course>;

/** Shape of every error response from our API routes. */
export type ApiError = { error: string };
