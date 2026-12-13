import { z } from "zod";
import { NOTES_MAX } from "@/lib/notes";

export const TOPIC_MIN = 2;
export const TOPIC_MAX = 120;

const Topic = z
  .string()
  .trim()
  .min(TOPIC_MIN, `Topic must be at least ${TOPIC_MIN} characters.`)
  .max(TOPIC_MAX, `Topic must be ${TOPIC_MAX} characters or fewer.`);

/** The user's own notes (optional). Empty string = no notes. */
export const Notes = z
  .string()
  .max(
    NOTES_MAX,
    `Notes must be ${NOTES_MAX.toLocaleString("en-US")} characters or fewer.`,
  );

/** Request body for POST /api/outline. Shared by client and server. */
export const OutlineRequest = z.object({
  topic: Topic,
  notes: Notes.optional(),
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
    topic: Topic,
    notes: Notes.optional(),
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

/** Same, when notes were provided: each question names its source chunks. */
export const GeneratedQuestionWithSources = GeneratedQuestion.extend({
  sourceChunkIds: z.array(z.string()).max(3),
});
export const GeneratedQuizWithSources = z.object({
  questions: z.array(GeneratedQuestionWithSources).length(3),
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
export const NoteChunkSchema = z.object({
  id: z.string().regex(/^N\d+$/),
  text: z.string().min(1).max(1_200),
});

export const QuizRequest = z.object({
  topic: Topic,
  lessonTitle: z.string().min(1).max(120),
  lessonMarkdown: z.string().min(1).max(LESSON_MARKDOWN_MAX),
  /** Only the note chunks the lesson cited (keeps the request small). */
  noteChunks: z.array(NoteChunkSchema).max(8).optional(),
});
export type QuizRequest = z.infer<typeof QuizRequest>;

/** Response body from POST /api/outline. */
export type OutlineResponse = {
  outline: Outline;
  /** Present when the whole course was cached: show it instantly. */
  cachedLessons?: Array<{
    markdown: string;
    quiz: Quiz;
    quizFlagged: boolean;
  }>;
};

/** Response body from POST /api/quiz. */
export type QuizResponse = { quiz: Quiz; flagged: boolean };

export const REPORT_REASONS = [
  "Incorrect information",
  "Confusing or unclear",
  "Quiz answer is wrong",
  "Inappropriate content",
  "Other",
] as const;

/** Request body for POST /api/report. */
export const ReportRequest = z.object({
  courseTopic: Topic,
  lessonIndex: z.number().int().min(0).max(4),
  reason: z.enum(REPORT_REASONS),
  usedNotes: z.boolean(),
});
export type ReportRequest = z.infer<typeof ReportRequest>;

export const SavedLesson = z.object({
  title: z.string().min(1).max(120),
  markdown: z.string().max(LESSON_MARKDOWN_MAX),
  quiz: Quiz.optional(),
  quizFlagged: z.boolean().optional(),
});

/** A finished course (saved in the browser, or shared). */
export const Course = z.object({
  id: z.string().min(1).max(64),
  topic: Topic,
  createdAt: z.string().max(40),
  usedNotes: z.boolean(),
  outline: Outline,
  lessons: z.array(SavedLesson).min(1).max(5),
  /** Note chunks, so citation chips keep working. */
  noteChunks: z.array(NoteChunkSchema).max(30).optional(),
  /** Full notes text — kept in the browser only, never shared. */
  notes: Notes.optional(),
  /** Set once the course has been shared. */
  shareId: z.string().max(32).optional(),
});
export type Course = z.infer<typeof Course>;

/** Request body for POST /api/share. */
export const ShareRequest = z.object({
  course: Course,
  /** The user agreed to share a course built from their notes. */
  confirmNotes: z.boolean(),
});
export type ShareRequest = z.infer<typeof ShareRequest>;

export type ApiErrorCode =
  | "invalid_input"
  | "payload_too_large"
  | "topic_rejected"
  /** This visitor hit the app's per-hour limit. */
  | "too_many_requests"
  /** Groq's free quota is busy (both models). */
  | "rate_limited"
  | "ai_failed"
  | "server_config";

/** Shape of every error response from our API routes. */
export type ApiError = {
  error: string;
  code: ApiErrorCode;
  retryAfterSeconds?: number;
  /** For too_many_requests: Unix ms when the visitor can try again. */
  resetAt?: number;
};
