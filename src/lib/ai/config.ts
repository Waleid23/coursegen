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
  /**
   * Quiz questions use a different model than lessons: on Groq's free tier
   * each model has its own tokens-per-minute budget (~8k), so spreading the
   * work lets a whole course finish without hitting the limit.
   */
  quizModel: process.env.QUIZ_MODEL || "qwen/qwen3.8-27b",
  verifierModel: process.env.VERIFIER_MODEL || "openai/gpt-oss-20b",
  // Groq's dedicated safeguard model allows only ~3 requests/min on the
  // free tier, so the small general model does the (tiny) topic check.
  topicCheckModel: process.env.TOPIC_CHECK_MODEL || "openai/gpt-oss-20b",

  /** Timeout for structured (JSON) calls. */
  structuredTimeoutMs: 20_000,
  /** For streamed lessons: max wait for the first token. */
  firstTokenTimeoutMs: 8_000,
  /** For streamed lessons: max silence between chunks before we give up. */
  streamIdleTimeoutMs: 15_000,
  maxRetries: 2,
} as const;

/**
 * Per-model Groq options. These models "think" before answering, and thinking
 * tokens count against the free-tier limit; for lessons, quizzes and the
 * verifier we keep reasoning low (faster, and uses less quota).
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
