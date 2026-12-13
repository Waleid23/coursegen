import { generateText, Output } from "ai";
import { aiConfig } from "@/lib/ai/config";
import { outlinePrompt } from "@/lib/ai/prompts";
import { groq, hasGroqKey } from "@/lib/ai/provider";
import { withRetry } from "@/lib/ai/withRetry";
import { aiErrorResponse, errorResponse, readJson } from "@/lib/http";
import { chunkNotes, stripCitations } from "@/lib/notes";
import { Outline, OutlineRequest } from "@/lib/schemas";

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

  const parsed = OutlineRequest.safeParse(json.body);
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "Invalid request.";
    return errorResponse(message, 400, "invalid_input");
  }
  const { topic } = parsed.data;
  const notes = chunkNotes(parsed.data.notes ?? "");

  try {
    const result = await withRetry(
      async ({ model, signal }) => {
        const { output } = await generateText({
          model: groq(model),
          output: Output.object({ schema: Outline }),
          instructions: outlinePrompt.instructions,
          prompt: outlinePrompt.build(topic, notes),
          abortSignal: signal,
          maxRetries: 0, // withRetry owns retries
        });
        // The SDK validates against the schema; validate again as a safety
        // net. A failure here throws ZodError, which withRetry retries.
        const outline = Outline.parse(output);
        if (!notes.length) return outline;
        // Titles shouldn't carry citations even if the model adds them.
        return Outline.parse({
          courseTitle: stripCitations(outline.courseTitle),
          summary: stripCitations(outline.summary),
          lessons: outline.lessons.map((l) => ({
            title: stripCitations(l.title),
            goal: stripCitations(l.goal),
          })),
        });
      },
      {
        step: "outline",
        primaryModel: aiConfig.primaryModel,
        fallbackModel: aiConfig.fallbackModel,
        timeoutMs: aiConfig.structuredTimeoutMs,
        maxRetries: aiConfig.maxRetries,
        signal: request.signal,
      },
    );
    return Response.json(result.value, {
      headers: { "X-Model": result.model, "X-Attempts": `${result.attempts}` },
    });
  } catch (error) {
    if (request.signal.aborted) return new Response(null, { status: 499 });
    return aiErrorResponse("outline", error);
  }
}
