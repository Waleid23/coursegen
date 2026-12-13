import { generateText, Output } from "ai";
import { aiConfig, fastGroqOptions } from "@/lib/ai/config";
import { EmptyOutputError } from "@/lib/ai/errors";
import { quizPrompt, verifierPrompt } from "@/lib/ai/prompts";
import { groq, hasGroqKey } from "@/lib/ai/provider";
import { withRetry } from "@/lib/ai/withRetry";
import { cache } from "@/lib/cache";
import {
  aiErrorResponse,
  enforceLimit,
  errorResponse,
  readJson,
} from "@/lib/http";
import { recordMetric } from "@/lib/metrics";
import { shuffleOptions, verifyQuiz } from "@/lib/quizVerify";
import { stripUrls } from "@/lib/safety";
import {
  type GeneratedQuestion,
  GeneratedQuestion as GeneratedQuestionSchema,
  GeneratedQuestionWithSources,
  GeneratedQuiz,
  GeneratedQuizWithSources,
  type QuizQuestion,
  QuizRequest,
  type QuizResponse,
  VerifierAnswers,
} from "@/lib/schemas";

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

  const parsed = QuizRequest.safeParse(json.body);
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "Invalid request.";
    return errorResponse(message, 400, "invalid_input");
  }
  const { topic, lessonTitle, lessonMarkdown } = parsed.data;
  const notes = parsed.data.noteChunks ?? [];
  const validIds = new Set(notes.map((c) => c.id));
  const signal = request.signal;

  const limited = await enforceLimit("ai", request);
  if (limited) return limited;

  // Quizzes for topic-only lessons can come from the cache.
  const cacheable = notes.length === 0;
  if (cacheable) {
    const cached = await cache.getQuiz(topic, lessonMarkdown);
    if (cache.enabled()) {
      recordMetric({ type: "cache", step: "quiz", hit: !!cached });
    }
    if (cached) {
      return Response.json(cached satisfies QuizResponse, {
        headers: { "X-Cache": "hit" },
      });
    }
  }

  // With notes, each question also names the chunks that support it.
  const quizSchema = notes.length ? GeneratedQuizWithSources : GeneratedQuiz;
  const questionSchema = notes.length
    ? GeneratedQuestionWithSources
    : GeneratedQuestionSchema;

  const generatorOptions = {
    primaryModel: aiConfig.quizModel,
    // Fall back to the lesson model (a different quota on Groq's free tier).
    fallbackModel: aiConfig.primaryModel,
    timeoutMs: aiConfig.structuredTimeoutMs,
    maxRetries: aiConfig.maxRetries,
    signal,
  };

  try {
    // 1. Generate the quiz (schema failures are retried by withRetry).
    const generated = await withRetry(
      async ({ model, signal }) => {
        const { output } = await generateText({
          model: groq(model),
          output: Output.object({ schema: quizSchema }),
          instructions: quizPrompt.instructions,
          prompt: quizPrompt.build(topic, lessonTitle, lessonMarkdown, notes),
          providerOptions: fastGroqOptions(model),
          abortSignal: signal,
          maxRetries: 0,
        });
        return quizSchema.parse(output).questions as GeneratedQuestion[];
      },
      { step: "quiz", ...generatorOptions },
    );

    // 2. Verify each answer key with a second model that can't see it.
    const { questions, stats } = await verifyQuiz(
      generated.value.map((q) => shuffleOptions(q)),
      {
        async verify(batch) {
          try {
            const { value } = await withRetry(
              async ({ model, signal }) => {
                const { output } = await generateText({
                  model: groq(model),
                  output: Output.object({ schema: VerifierAnswers }),
                  instructions: verifierPrompt.instructions,
                  prompt: verifierPrompt.build(lessonMarkdown, batch),
                  providerOptions: fastGroqOptions(model),
                  abortSignal: signal,
                  maxRetries: 0,
                });
                const { answers } = VerifierAnswers.parse(output);
                if (answers.length !== batch.length) {
                  throw new EmptyOutputError(); // wrong count: retry
                }
                return answers;
              },
              {
                step: "quiz_verify",
                primaryModel: aiConfig.verifierModel,
                // Fall back to a model that is NOT the quiz writer, so the
                // check stays independent.
                fallbackModel: aiConfig.primaryModel,
                timeoutMs: aiConfig.structuredTimeoutMs,
                maxRetries: 1,
                signal,
              },
            );
            return value;
          } catch (error) {
            if (signal.aborted) throw error;
            // Verifier unavailable: keep the questions, marked unverified.
            return batch.map(() => null);
          }
        },
        async regenerate(rejected, keep) {
          const { value } = await withRetry(
            async ({ model, signal }) => {
              const { output } = await generateText({
                model: groq(model),
                output: Output.object({ schema: questionSchema }),
                instructions: quizPrompt.instructions,
                prompt: quizPrompt.rebuildOne(
                  lessonMarkdown,
                  rejected,
                  keep,
                  notes,
                ),
                providerOptions: fastGroqOptions(model),
                abortSignal: signal,
                maxRetries: 0,
              });
              return questionSchema.parse(output) as GeneratedQuestion;
            },
            { step: "quiz_regenerate", ...generatorOptions },
          );
          return shuffleOptions(value);
        },
      },
    );

    recordMetric({ type: "quiz_verification", ...stats });

    // 3. No AI-written URLs; keep only source ids that really exist.
    let urls = 0;
    const noUrls = (s: string) => {
      const r = stripUrls(s);
      urls += r.removed;
      return r.text;
    };
    let bad = 0;
    let valid = 0;
    const cleaned: QuizQuestion[] = questions.map((raw) => {
      const q = {
        ...raw,
        question: noUrls(raw.question),
        options: raw.options.map(noUrls),
        explanation: noUrls(raw.explanation),
      };
      if (!notes.length) return { ...q, sourceChunkIds: undefined };
      const ids = [...new Set(q.sourceChunkIds ?? [])];
      const kept = ids.filter((id) => validIds.has(id));
      valid += kept.length;
      bad += ids.length - kept.length;
      return { ...q, sourceChunkIds: kept };
    });
    if (notes.length) {
      recordMetric({ type: "citations", step: "quiz", valid, bad });
    }
    if (urls) recordMetric({ type: "urls_removed", step: "quiz", count: urls });

    const body: QuizResponse = {
      quiz: { questions: cleaned },
      flagged: stats.flagged > 0,
    };
    if (cacheable) await cache.setQuiz(topic, lessonMarkdown, body);
    return Response.json(body);
  } catch (error) {
    if (signal.aborted) return new Response(null, { status: 499 });
    return aiErrorResponse("quiz", error);
  }
}
