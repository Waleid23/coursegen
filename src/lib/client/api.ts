import { type ApiError, type LessonRequest, Outline } from "@/lib/schemas";

/** Thrown for any failed API call; `message` is safe to show to users. */
export class ApiCallError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiCallError";
  }
}

async function readError(res: Response): Promise<ApiCallError> {
  let message = "Something went wrong. Please try again.";
  try {
    const data = (await res.json()) as Partial<ApiError>;
    if (data.error) message = data.error;
  } catch {
    // Non-JSON error body: keep the generic message.
  }
  return new ApiCallError(message, res.status);
}

function postJson(url: string, body: unknown, signal: AbortSignal) {
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
}

export async function fetchOutline(
  topic: string,
  signal: AbortSignal,
): Promise<Outline> {
  const res = await postJson("/api/outline", { topic }, signal);
  if (!res.ok) throw await readError(res);
  return Outline.parse(await res.json());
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
  if (!res.body) throw new ApiCallError("No response from the server.", 502);

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let full = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    full += value;
    onText(value);
  }
  if (full.trim().length === 0) {
    throw new ApiCallError("The AI returned an empty lesson.", 502);
  }
  return full;
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}
