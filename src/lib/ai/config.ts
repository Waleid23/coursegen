import "server-only";
import type { GroqLanguageModelChatOptions } from "@ai-sdk/groq";

/**
 * Single source of truth for model names and AI call settings.
 * Every value can be overridden with an env var (see .env.example).
 * Current Groq models: https://console.groq.com/docs/models
 */
export const aiConfig = {
  primaryModel: process.env.PRIMARY_MODEL || "openai/gpt-oss-120b",
  // A different model family: Groq rate limits are per model.
  fallbackModel: process.env.FALLBACK_MODEL || "qwen/qwen3.8-27b",
  verifierModel: process.env.VERIFIER_MODEL || "openai/gpt-oss-20b",
  topicCheckModel:
    process.env.TOPIC_CHECK_MODEL || "openai/gpt-oss-safeguard-20b",

  /** Timeout for structured (JSON) calls. */
  structuredTimeoutMs: 20_000,
  /** For streamed lessons: max wait for the first token. */
  firstTokenTimeoutMs: 8_000,
  /** For streamed lessons: max silence between chunks before we give up. */
  streamIdleTimeoutMs: 15_000,
  maxRetries: 2,
} as const;

/**
 * Per-model Groq options. These models "think" before answering; for lessons
 * we keep reasoning low so the first words appear quickly.
 */
export function fastGroqOptions(model: string): {
  groq: GroqLanguageModelChatOptions;
} {
  if (model.startsWith("openai/gpt-oss")) {
    return { groq: { reasoningEffort: "low" } };
  }
  if (model.startsWith("qwen/")) {
    return { groq: { reasoningEffort: "none" } };
  }
  return { groq: {} };
}
