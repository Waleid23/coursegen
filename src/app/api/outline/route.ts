import { APICallError, generateText, Output } from "ai";
import { aiConfig } from "@/lib/ai/config";
import { outlinePrompt } from "@/lib/ai/prompts";
import { groq, hasGroqKey } from "@/lib/ai/provider";
import { type ApiError, Outline, OutlineRequest } from "@/lib/schemas";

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

  const parsed = OutlineRequest.safeParse(body);
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "Invalid request.";
    return errorResponse(message, 400);
  }

  try {
    const { output } = await generateText({
      model: groq(aiConfig.primaryModel),
      output: Output.object({ schema: Outline }),
      instructions: outlinePrompt.instructions,
      prompt: outlinePrompt.build(parsed.data.topic),
      abortSignal: AbortSignal.timeout(aiConfig.structuredTimeoutMs),
    });
    // The SDK validates against the schema; validate again as a safety net.
    return Response.json(Outline.parse(output));
  } catch (error) {
    // Retries and model fallback arrive in Phase 3.
    if (APICallError.isInstance(error) && error.statusCode === 429) {
      return errorResponse(
        "Our free AI quota is busy — try again in a minute.",
        429,
      );
    }
    console.error("[outline] generation failed:", error);
    return errorResponse("Couldn't build the outline. Please try again.", 502);
  }
}
