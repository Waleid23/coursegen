import { generateText, Output } from "ai";
import { aiConfig } from "@/lib/ai/config";
import { outlinePrompt } from "@/lib/ai/prompts";
import { groq, hasGroqKey } from "@/lib/ai/provider";
import { withRetry } from "@/lib/ai/withRetry";
import { cache, getCachedCourse } from "@/lib/cache";
import {
  aiErrorResponse,
  enforceLimit,
  errorResponse,
  readJson,
} from "@/lib/http";
import { recordMetric } from "@/lib/metrics";
import { chunkNotes, stripCitations } from "@/lib/notes";
import { stripUrls } from "@/lib/safety";
import { Outline, OutlineRequest, type OutlineResponse } from "@/lib/schemas";
import { checkTopic } from "@/lib/topicCheck";

const REJECTED_MESSAGE =
  "CourseCraft can't build a course on that topic — try a different one.";
const SELF_HARM_MESSAGE =
  "CourseCraft can't build a course on that. If you're going through a hard time, you don't have to face it alone — in the US you can call or text 988 (Suicide & Crisis Lifeline), or find a local helpline at findahelpline.com.";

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
  const notesText = parsed.data.notes?.trim() ?? "";
  const notes = chunkNotes(notesText);
  const usedNotes = notes.length > 0;

  // Each outline request starts a course: 5 per hour per IP.
  const limited = await enforceLimit("course", request);
  if (limited) return limited;

  // Topic-only courses can come from the cache (never courses with notes).
  if (!usedNotes) {
    const cachedOutline = await cache.getOutline(topic);
    if (cache.enabled()) {
      recordMetric({ type: "cache", step: "outline", hit: !!cachedOutline });
    }
    if (cachedOutline) {
      // Already approved by the topic check when it was first built.
      recordMetric({ type: "topic_check", result: "cached" });
      const cachedLessons = await getCachedCourse(topic, cachedOutline);
      recordMetric({ type: "cache", step: "course", hit: !!cachedLessons });
      recordMetric({ type: "course_started", usedNotes, cached: true });
      const body: OutlineResponse = {
        outline: cachedOutline,
        ...(cachedLessons ? { cachedLessons } : {}),
      };
      return Response.json(body, { headers: { "X-Cache": "hit" } });
    }
  }

  // Screen for clearly harmful topics before spending AI quota on them.
  const check = await checkTopic(topic, notesText, request.signal);
  recordMetric({
    type: "topic_check",
    result: check.allowed
      ? check.source === "skipped"
        ? "skipped"
        : "allowed"
      : "rejected",
    ...(check.source !== "skipped" ? { source: check.source } : {}),
  });
  if (!check.allowed) {
    return errorResponse(
      check.selfHarm ? SELF_HARM_MESSAGE : REJECTED_MESSAGE,
      400,
      "topic_rejected",
    );
  }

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
        // No AI-written URLs anywhere; no citations in titles.
        let urls = 0;
        const clean = (s: string) => {
          const r = stripUrls(s);
          urls += r.removed;
          return stripCitations(r.text);
        };
        const cleaned = Outline.parse({
          courseTitle: clean(outline.courseTitle),
          summary: clean(outline.summary),
          lessons: outline.lessons.map((l) => ({
            title: clean(l.title),
            goal: clean(l.goal),
          })),
        });
        if (urls) {
          recordMetric({ type: "urls_removed", step: "outline", count: urls });
        }
        return cleaned;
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

    if (!usedNotes) await cache.setOutline(topic, result.value);
    recordMetric({ type: "course_started", usedNotes, cached: false });

    const body: OutlineResponse = { outline: result.value };
    return Response.json(body, {
      headers: { "X-Model": result.model, "X-Attempts": `${result.attempts}` },
    });
  } catch (error) {
    if (request.signal.aborted) return new Response(null, { status: 499 });
    return aiErrorResponse("outline", error);
  }
}
