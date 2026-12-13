import "server-only";
import { streamText, type TextStreamPart, type ToolSet } from "ai";
import { aiConfig, fastGroqOptions } from "@/lib/ai/config";
import { AttemptTimeoutError, EmptyOutputError } from "@/lib/ai/errors";
import { groq } from "@/lib/ai/provider";

type Part = TextStreamPart<ToolSet>;

/**
 * Starts streaming a lesson and resolves once the FIRST piece of text has
 * arrived (so withRetry's timeout acts as a first-token timeout). Errors
 * before the first token (429, bad model, etc.) reject, so they can be
 * retried. Returns a stream of text that begins with that first piece.
 */
export async function startLessonStream(opts: {
  model: string;
  instructions: string;
  prompt: string;
  signal: AbortSignal;
  onFinish: (fullText: string) => void;
  onStreamError: (error: unknown) => void;
}): Promise<ReadableStream<string>> {
  const result = streamText({
    model: groq(opts.model),
    instructions: opts.instructions,
    prompt: opts.prompt,
    providerOptions: fastGroqOptions(opts.model),
    abortSignal: opts.signal,
    maxRetries: 0, // withRetry owns retries
  });

  const parts: AsyncIterator<Part> = result.stream[Symbol.asyncIterator]();

  // Wait for the first text (skipping reasoning and other non-text parts).
  let first: string | null = null;
  while (first === null) {
    const { done, value } = await parts.next();
    if (done) throw new EmptyOutputError();
    if (value.type === "error") throw value.error;
    if (value.type === "text-delta" && value.text) first = value.text;
  }

  /** Next stream part, or AttemptTimeoutError if the model goes silent. */
  async function nextWithIdleTimeout(): Promise<IteratorResult<Part>> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const idle = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new AttemptTimeoutError(aiConfig.streamIdleTimeoutMs)),
        aiConfig.streamIdleTimeoutMs,
      );
    });
    try {
      return await Promise.race([parts.next(), idle]);
    } finally {
      clearTimeout(timer);
    }
  }

  let full = first;
  return new ReadableStream<string>({
    start(controller) {
      controller.enqueue(first);
    },
    async pull(controller) {
      // Loop until we enqueue text, finish, or fail.
      for (;;) {
        let next: IteratorResult<Part>;
        try {
          next = await nextWithIdleTimeout();
        } catch (error) {
          // Stalled or broke mid-stream: stop the Groq request and end our
          // stream with an error so the client can regenerate the lesson.
          void parts.return?.();
          opts.onStreamError(error);
          controller.error(error);
          return;
        }
        if (next.done) {
          opts.onFinish(full);
          controller.close();
          return;
        }
        const part = next.value;
        if (part.type === "error") {
          opts.onStreamError(part.error);
          controller.error(part.error);
          return;
        }
        if (part.type === "text-delta" && part.text) {
          full += part.text;
          controller.enqueue(part.text);
          return;
        }
      }
    },
    async cancel() {
      await parts.return?.();
    },
  });
}
