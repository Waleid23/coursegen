import {
  type ApiError,
  type ApiErrorCode,
  type LessonRequest,
  Outline,
  type OutlineResponse,
  Quiz,
  type QuizRequest,
  type QuizResponse,
} from "@/lib/schemas";

/** Thrown for any failed API call; `message` is safe to show to users. */
export class ApiCallError extends Error {
  constructor(
    message: string,
    readonly code: ApiErrorCode | "network" | "cut_off",
    /** For rate limits: seconds until the AI quota frees up, if known. */
    readonly retryAfterSeconds?: number,
    /** For too_many_requests: Unix ms when this visitor can try again. */
    readonly resetAt?: number,
  ) {
    super(message);
    this.name = "ApiCallError";
  }
}

async function readError(res: Response): Promise<ApiCallError> {
  try {
    const data = (await res.json()) as Partial<ApiError>;
    if (data.error && data.code) {
      return new ApiCallError(
        data.error,
        data.code,
        data.retryAfterSeconds,
        data.resetAt,
      );
    }
  } catch {
    // Non-JSON error body: fall through to the generic message.
  }
  return new ApiCallError(
    "Something went wrong. Please try again.",
    "ai_failed",
  );
}

async function postJson(
  url: string,
  body: unknown,
  signal: AbortSignal,
): Promise<Response> {
  try {
    return await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (isAbortError(error)) throw error;
    throw new ApiCallError(
      "Couldn't reach the server. Check your connection.",
      "network",
    );
  }
}

export async function fetchOutline(
  topic: string,
  notes: string,
  signal: AbortSignal,
): Promise<OutlineResponse> {
  const body = notes ? { topic, notes } : { topic };
  const res = await postJson("/api/outline", body, signal);
  if (!res.ok) throw await readError(res);
  const data = (await res.json()) as OutlineResponse;
  return {
    outline: Outline.parse(data.outline),
    cachedLessons: data.cachedLessons?.map((l) => ({
      markdown: String(l.markdown),
      quiz: Quiz.parse(l.quiz),
      quizFlagged: Boolean(l.quizFlagged),
    })),
  };
}

export async function fetchQuiz(
  request: QuizRequest,
  signal: AbortSignal,
): Promise<QuizResponse> {
  const res = await postJson("/api/quiz", request, signal);
  if (!res.ok) throw await readError(res);
  const data = (await res.json()) as QuizResponse;
  return { quiz: Quiz.parse(data.quiz), flagged: Boolean(data.flagged) };
}

/**
 * Streams one lesson. Calls `onText` with each new piece of text as it
 * arrives, and resolves with the full lesson when the stream ends.
 */
export async function streamLesson(
  request: LessonRequest,
  signal: AbortSignal,
  onText: (chunk: string) => void,
): Promise<string> {
  const res = await postJson("/api/lesson", request, signal);
  if (!res.ok) throw await readError(res);
  if (!res.body) {
    throw new ApiCallError("No response from the server.", "ai_failed");
  }

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let full = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      full += value;
      onText(value);
    }
  } catch (error) {
    if (isAbortError(error)) throw error;
    throw new ApiCallError(
      "The lesson was cut off partway through.",
      "cut_off",
    );
  }
  if (full.trim().length === 0) {
    throw new ApiCallError("The AI returned an empty lesson.", "ai_failed");
  }
  return full;
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}
