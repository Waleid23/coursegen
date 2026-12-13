import { aiConfig } from "@/lib/ai/config";
import { AttemptTimeoutError } from "@/lib/ai/errors";
import { startLessonStream } from "@/lib/ai/lessonStream";
import { lessonPrompt } from "@/lib/ai/prompts";
import { hasGroqKey } from "@/lib/ai/provider";
import { withRetry } from "@/lib/ai/withRetry";
import { aiErrorResponse, errorResponse, readJson } from "@/lib/http";
import { recordMetric } from "@/lib/metrics";
import {
  chunkNotes,
  selectRelevantChunks,
  validateCitations,
} from "@/lib/notes";
import { LessonRequest } from "@/lib/schemas";
import { stripUrls } from "@/lib/safety";
import { validateLesson } from "@/lib/validate";

export async function POST(request: Request): Promise<Response> {
  if (!hasGroqKey()) {
    return errorResponse(
      "The server is missing its AI key.",
      500,
      "server_config",
    );
  }

  const json = await readJson(request);
  if (!json.ok) return json.response;

  const parsed = LessonRequest.safeParse(json.body);
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "Invalid request.";
    return errorResponse(message, 400, "invalid_input");
  }
  const { topic, outline, lessonIndex, regenerate } = parsed.data;
  const allChunks = chunkNotes(parsed.data.notes ?? "");
  const lesson = outline.lessons[lessonIndex];
  // Only the chunks relevant to this lesson (free-tier token budget).
  const lessonChunks = selectRelevantChunks(
    allChunks,
    `${lesson.title} ${lesson.goal}`,
  );
  const validIds = new Set(allChunks.map((c) => c.id));

  try {
    const result = await withRetry(
      ({ model, signal }) =>
        startLessonStream({
          model,
          signal,
          instructions: lessonPrompt.instructions,
          prompt: lessonPrompt.build(topic, outline, lessonIndex, lessonChunks),
          onFinish(fullText) {
            // The client hides URLs when rendering; count them here.
            const urls = stripUrls(fullText).removed;
            if (urls) {
              recordMetric({
                type: "urls_removed",
                step: "lesson",
                count: urls,
              });
            }
            if (allChunks.length) {
              // The client strips bad citations when rendering; count them here.
              const cites = validateCitations(fullText, validIds);
              recordMetric({
                type: "citations",
                step: "lesson",
                valid: cites.validCount,
                bad: cites.badCount,
              });
            }
            const check = validateLesson(fullText);
            recordMetric({
              type: "lesson_validation",
              ok: check.ok,
              problems: check.problems,
              wordCount: check.wordCount,
              regeneration: regenerate ?? null,
            });
          },
          onStreamError(error) {
            if (signal.aborted) return; // user pressed Stop
            console.error("[lesson] stream broke mid-way:", error);
            recordMetric({
              type: "lesson_stream_error",
              model,
              reason:
                error instanceof AttemptTimeoutError ? "stalled" : "error",
            });
          },
        }),
      {
        step: "lesson",
        // If the last try stalled mid-stream, start with the other model.
        primaryModel:
          regenerate === "cut_off"
            ? aiConfig.fallbackModel
            : aiConfig.primaryModel,
        fallbackModel:
          regenerate === "cut_off"
            ? aiConfig.primaryModel
            : aiConfig.fallbackModel,
        timeoutMs: aiConfig.firstTokenTimeoutMs,
        maxRetries: aiConfig.maxRetries,
        signal: request.signal,
      },
    );

    return new Response(result.value.pipeThrough(new TextEncoderStream()), {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "X-Model": result.model,
        "X-Attempts": `${result.attempts}`,
      },
    });
  } catch (error) {
    if (request.signal.aborted) return new Response(null, { status: 499 });
    return aiErrorResponse("lesson", error);
  }
}
