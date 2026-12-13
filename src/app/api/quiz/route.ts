import { generateText, Output } from "ai";
import { aiConfig, fastGroqOptions } from "@/lib/ai/config";
import { quizPrompt, verifierPrompt } from "@/lib/ai/prompts";
import { groq, hasGroqKey } from "@/lib/ai/provider";
import { EmptyOutputError } from "@/lib/ai/errors";
import { withRetry } from "@/lib/ai/withRetry";
import { aiErrorResponse, errorResponse, readJson } from "@/lib/http";
import { recordMetric } from "@/lib/metrics";
import { shuffleOptions, verifyQuiz } from "@/lib/quizVerify";
import {
  GeneratedQuestion,
  GeneratedQuiz,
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
  const signal = request.signal;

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
          output: Output.object({ schema: GeneratedQuiz }),
          instructions: quizPrompt.instructions,
          prompt: quizPrompt.build(topic, lessonTitle, lessonMarkdown),
          providerOptions: fastGroqOptions(model),
          abortSignal: signal,
          maxRetries: 0,
        });
        return GeneratedQuiz.parse(output);
      },
      { step: "quiz", ...generatorOptions },
    );

    // 2. Verify each answer key with a second model that can't see it.
    const { questions, stats } = await verifyQuiz(
      generated.value.questions.map((q) => shuffleOptions(q)),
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
                output: Output.object({ schema: GeneratedQuestion }),
                instructions: quizPrompt.instructions,
                prompt: quizPrompt.rebuildOne(lessonMarkdown, rejected, keep),
                providerOptions: fastGroqOptions(model),
                abortSignal: signal,
                maxRetries: 0,
              });
              return GeneratedQuestion.parse(output);
            },
            { step: "quiz_regenerate", ...generatorOptions },
          );
          return shuffleOptions(value);
        },
      },
    );

    recordMetric({ type: "quiz_verification", ...stats });

    const body: QuizResponse = {
      quiz: { questions },
      flagged: stats.flagged > 0,
    };
    return Response.json(body);
  } catch (error) {
    if (signal.aborted) return new Response(null, { status: 499 });
    return aiErrorResponse("quiz", error);
  }
}
