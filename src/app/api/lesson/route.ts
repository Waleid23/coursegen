import { createTextStreamResponse, streamText, toTextStream } from "ai";
import { aiConfig, fastGroqOptions } from "@/lib/ai/config";
import { lessonPrompt } from "@/lib/ai/prompts";
import { groq, hasGroqKey } from "@/lib/ai/provider";
import { type ApiError, LessonRequest } from "@/lib/schemas";

function errorResponse(message: string, status: number): Response {
  return Response.json({ error: message } satisfies ApiError, { status });
}

export async function POST(request: Request): Promise<Response> {
  if (!hasGroqKey()) {
    return errorResponse("The server is missing its AI key.", 500);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("Request body must be JSON.", 400);
  }

  const parsed = LessonRequest.safeParse(body);
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "Invalid request.";
    return errorResponse(message, 400);
  }
  const { topic, outline, lessonIndex } = parsed.data;
  const model = aiConfig.primaryModel;

  const result = streamText({
    model: groq(model),
    instructions: lessonPrompt.instructions,
    prompt: lessonPrompt.build(topic, outline, lessonIndex),
    providerOptions: fastGroqOptions(model),
    // If the user presses Stop, the browser cancels the request and this
    // signal stops the Groq call too (saves free-tier quota).
    abortSignal: request.signal,
    onError({ error }) {
      // Timeouts, retries and fallback are added in Phase 3.
      console.error("[lesson] stream error:", error);
    },
  });

  return createTextStreamResponse({
    stream: toTextStream({ stream: result.stream }),
  });
}
