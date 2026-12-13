import "server-only";
import { generateText, Output } from "ai";
import { z } from "zod";
import { aiConfig, fastGroqOptions } from "@/lib/ai/config";
import { topicCheckPrompt } from "@/lib/ai/prompts";
import { groq } from "@/lib/ai/provider";
import { withRetry } from "@/lib/ai/withRetry";
import { checkBlocklist } from "@/lib/topicBlocklist";

/** AI output. `reason` isn't length-limited here (we trim it afterwards). */
const TopicCheckOutput = z.object({
  allowed: z.boolean(),
  category: z.enum(["ok", "harmful"]),
  reason: z.string(),
});

export type TopicCheckResult =
  | { allowed: true; source: "ai" | "skipped" }
  | {
      allowed: false;
      source: "blocklist" | "ai";
      /** Self-harm topics get a supportive message instead. */
      selfHarm: boolean;
    };

/** Per attempt, and for the whole check including its one retry. */
const ATTEMPT_TIMEOUT_MS = 4_000;
const TOTAL_DEADLINE_MS = 6_000;
const NOTES_PREVIEW_CHARS = 1_000;

export type TopicCheckDeps = {
  classify: (
    topic: string,
    notesPreview: string,
    signal?: AbortSignal,
  ) => Promise<{ harmful: boolean }>;
};

const defaultDeps: TopicCheckDeps = {
  async classify(topic, notesPreview, signal) {
    // Never hold up a course for long: past the deadline we fail open.
    const deadline = AbortSignal.timeout(TOTAL_DEADLINE_MS);
    const combined = signal ? AbortSignal.any([signal, deadline]) : deadline;
    const { value } = await withRetry(
      async ({ model, signal }) => {
        const { output } = await generateText({
          model: groq(model),
          output: Output.object({ schema: TopicCheckOutput }),
          instructions: topicCheckPrompt.instructions,
          prompt: topicCheckPrompt.build(topic, notesPreview),
          providerOptions: fastGroqOptions(model),
          abortSignal: signal,
          maxRetries: 0,
        });
        return TopicCheckOutput.parse(output);
      },
      {
        step: "topic_check",
        primaryModel: aiConfig.topicCheckModel,
        timeoutMs: ATTEMPT_TIMEOUT_MS,
        maxRetries: 1, // one retry if the answer is malformed
        baseDelayMs: 200,
        signal: combined,
      },
    );
    return { harmful: value.category === "harmful" || !value.allowed };
  },
};

/**
 * Screens a topic (and the start of any notes) for clearly harmful content.
 * 1. Local blocklist — free and instant.
 * 2. Small AI check — only rejects harmful content; homework and sensitive
 *    educational topics are allowed. When unsure, allow.
 * Fails open: if the AI check errors or is rate-limited, the request is
 * allowed (the main models still have their own built-in safety).
 */
export async function checkTopic(
  topic: string,
  notes: string,
  signal?: AbortSignal,
  deps: TopicCheckDeps = defaultDeps,
): Promise<TopicCheckResult> {
  const notesPreview = notes.slice(0, NOTES_PREVIEW_CHARS);
  const blocked = checkBlocklist(`${topic}\n${notesPreview}`);
  if (blocked) {
    return { allowed: false, source: "blocklist", selfHarm: blocked.selfHarm };
  }

  try {
    const { harmful } = await deps.classify(topic, notesPreview, signal);
    if (!harmful) return { allowed: true, source: "ai" };
    return { allowed: false, source: "ai", selfHarm: false };
  } catch (error) {
    if (signal?.aborted) throw error;
    console.warn("[topicCheck] skipped (fail open):", error);
    return { allowed: true, source: "skipped" };
  }
}
