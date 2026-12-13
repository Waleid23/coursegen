import { afterEach, describe, expect, it, vi } from "vitest";

// Fake streamText: each test sets the parts the "model" will emit.
let script: Array<{ type: string; text?: string; error?: unknown } | "hang">;

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ai")>();
  return {
    ...actual,
    streamText: () => ({
      stream: (async function* () {
        for (const part of script) {
          if (part === "hang") await new Promise(() => {});
          yield part;
        }
      })(),
    }),
  };
});

const { startLessonStream } = await import("@/lib/ai/lessonStream");
const { AttemptTimeoutError, EmptyOutputError } =
  await import("@/lib/ai/errors");

function start() {
  const onFinish = vi.fn();
  const onStreamError = vi.fn();
  const promise = startLessonStream({
    model: "m",
    instructions: "",
    prompt: "",
    signal: new AbortController().signal,
    onFinish,
    onStreamError,
  });
  return { promise, onFinish, onStreamError };
}

async function readAll(stream: ReadableStream<string>): Promise<string> {
  const reader = stream.getReader();
  let out = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return out;
    out += value;
  }
}

afterEach(() => vi.useRealTimers());

describe("startLessonStream", () => {
  it("resolves at the first text and streams the rest", async () => {
    script = [
      { type: "reasoning-delta", text: "thinking" },
      { type: "text-delta", text: "Hello " },
      { type: "text-delta", text: "world" },
    ];
    const { promise, onFinish } = start();
    expect(await readAll(await promise)).toBe("Hello world");
    expect(onFinish).toHaveBeenCalledWith("Hello world");
  });

  it("rejects (so withRetry can retry) on an error before the first text", async () => {
    script = [{ type: "error", error: new Error("429") }];
    await expect(start().promise).rejects.toThrow("429");
  });

  it("rejects with EmptyOutputError when no text arrives", async () => {
    script = [{ type: "reasoning-delta", text: "hmm" }];
    await expect(start().promise).rejects.toBeInstanceOf(EmptyOutputError);
  });

  it("errors the stream if the model goes silent mid-lesson", async () => {
    vi.useFakeTimers();
    script = [{ type: "text-delta", text: "Partial " }, "hang"];
    const { promise, onStreamError } = start();
    const reading = readAll(await promise);
    const expectation =
      expect(reading).rejects.toBeInstanceOf(AttemptTimeoutError);
    await vi.advanceTimersByTimeAsync(16_000);
    await expectation;
    expect(onStreamError).toHaveBeenCalledOnce();
  });
});
