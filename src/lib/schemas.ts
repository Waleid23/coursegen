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

/** Request body for POST /api/lesson. */
export const LessonRequest = z
  .object({
    topic: OutlineRequest.shape.topic,
    outline: Outline,
    lessonIndex: z.number().int().min(0),
    /** Why the client is re-requesting this lesson (for metrics). */
    regenerate: z.enum(["validation", "cut_off", "user"]).optional(),
  })
  .refine((r) => r.lessonIndex < r.outline.lessons.length, {
    message: "lessonIndex is out of range.",
    path: ["lessonIndex"],
  });
export type LessonRequest = z.infer<typeof LessonRequest>;

export const LESSON_MARKDOWN_MAX = 12_000;

/** One question as the AI generates it. */
export const GeneratedQuestion = z.object({
  question: z.string().min(1).max(300),
  options: z
    .array(z.string().min(1).max(200))
    .length(4)
    .refine((opts) => new Set(opts).size === opts.length, {
      message: "Options must be distinct.",
    }),
  correctIndex: z.number().int().min(0).max(3),
  explanation: z.string().max(300),
});
export type GeneratedQuestion = z.infer<typeof GeneratedQuestion>;

/** AI output schema for the quiz step. */
export const GeneratedQuiz = z.object({
  questions: z.array(GeneratedQuestion).length(3),
});

/** A question as stored and shown in the app. */
export const QuizQuestion = GeneratedQuestion.extend({
  sourceChunkIds: z.array(z.string()).optional(),
  /** The verifier still disagreed with the answer key after one retry. */
  flagged: z.boolean().optional(),
});
export type QuizQuestion = z.infer<typeof QuizQuestion>;

export const Quiz = z.object({ questions: z.array(QuizQuestion).length(3) });
export type Quiz = z.infer<typeof Quiz>;

/** Verifier output: the option it picks for each question, in order. */
export const VerifierAnswers = z.object({
  answers: z.array(z.number().int().min(0).max(3)).min(1).max(3),
});

/** Request body for POST /api/quiz. */
export const QuizRequest = z.object({
  topic: OutlineRequest.shape.topic,
  lessonTitle: z.string().min(1).max(120),
  lessonMarkdown: z.string().min(1).max(LESSON_MARKDOWN_MAX),
});
export type QuizRequest = z.infer<typeof QuizRequest>;

/** Response body from POST /api/quiz. */
export type QuizResponse = { quiz: Quiz; flagged: boolean };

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

export type ApiErrorCode =
  "invalid_input" | "rate_limited" | "ai_failed" | "server_config";

/** Shape of every error response from our API routes. */
export type ApiError = {
  error: string;
  code: ApiErrorCode;
  retryAfterSeconds?: number;
};
