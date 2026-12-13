import { describe, expect, it, vi } from "vitest";
import { shuffleOptions, type VerifyDeps, verifyQuiz } from "@/lib/quizVerify";
import type { GeneratedQuestion } from "@/lib/schemas";

function q(name: string, correctIndex = 0): GeneratedQuestion {
  return {
    question: name,
    options: [`${name}-a`, `${name}-b`, `${name}-c`, `${name}-d`],
    correctIndex,
    explanation: "Because.",
  };
}

/** Verifier that answers per question name; null = verifier unavailable. */
function verifier(
  answers: Record<string, number | null>,
): VerifyDeps["verify"] {
  return vi.fn(async (batch: GeneratedQuestion[]) =>
    batch.map((question) => answers[question.question] ?? null),
  );
}

describe("shuffleOptions", () => {
  it("keeps correctIndex pointing at the same answer text", () => {
    const original = q("x", 0);
    for (let seed = 0; seed < 20; seed++) {
      let n = seed;
      const random = () => (n = (n * 9301 + 49297) % 233280) / 233280;
      const shuffled = shuffleOptions(original, random);
      expect(shuffled.options[shuffled.correctIndex]).toBe("x-a");
      expect([...shuffled.options].sort()).toEqual(
        [...original.options].sort(),
      );
    }
  });

  it("moves the answer off position 0 for some shuffles", () => {
    const positions = new Set(
      Array.from({ length: 50 }, () => shuffleOptions(q("x", 0)).correctIndex),
    );
    expect(positions.size).toBeGreaterThan(1);
  });
});

describe("verifyQuiz", () => {
  it("checks the whole quiz in one verifier call", async () => {
    const verify = verifier({ a: 0, b: 0, c: 0 });
    await verifyQuiz([q("a"), q("b"), q("c")], { verify, regenerate: vi.fn() });
    expect(verify).toHaveBeenCalledTimes(1);
  });

  it("keeps questions the verifier agrees with", async () => {
    const regenerate = vi.fn();
    const { questions, stats } = await verifyQuiz([q("a"), q("b"), q("c")], {
      verify: verifier({ a: 0, b: 0, c: 0 }),
      regenerate,
    });
    expect(questions.map((x) => x.question)).toEqual(["a", "b", "c"]);
    expect(questions.some((x) => x.flagged)).toBe(false);
    expect(stats).toMatchObject({ agreedFirstTry: 3, flagged: 0 });
    expect(regenerate).not.toHaveBeenCalled();
  });

  it("replaces a disputed question when the new one passes", async () => {
    const { questions, stats } = await verifyQuiz([q("a"), q("bad"), q("c")], {
      verify: verifier({ a: 0, bad: 2, c: 0, fixed: 1 }),
      regenerate: async () => q("fixed", 1),
    });
    expect(questions[1]).toMatchObject({ question: "fixed" });
    expect(questions[1].flagged).toBeUndefined();
    expect(stats).toMatchObject({
      agreedFirstTry: 2,
      fixedByRegeneration: 1,
      flagged: 0,
    });
  });

  it("flags the question if the verifier still disagrees", async () => {
    const { questions, stats } = await verifyQuiz([q("a"), q("bad"), q("c")], {
      verify: verifier({ a: 0, bad: 2, c: 0, stillBad: 3 }),
      regenerate: async () => q("stillBad", 0),
    });
    expect(questions[1]).toMatchObject({ question: "stillBad", flagged: true });
    expect(stats.flagged).toBe(1);
  });

  it("flags the original if regeneration fails", async () => {
    const { questions } = await verifyQuiz([q("bad"), q("b"), q("c")], {
      verify: verifier({ bad: 1, b: 0, c: 0 }),
      regenerate: async () => {
        throw new Error("rate limited");
      },
    });
    expect(questions[0]).toMatchObject({ question: "bad", flagged: true });
  });

  it("keeps questions unflagged when the verifier is unavailable", async () => {
    const { questions, stats } = await verifyQuiz([q("a"), q("b"), q("c")], {
      verify: verifier({}),
      regenerate: vi.fn(),
    });
    expect(questions.some((x) => x.flagged)).toBe(false);
    expect(stats.unverified).toBe(3);
  });

  it("never sends the answer key to the verifier", async () => {
    // The verifier only receives question + options; correctIndex must not
    // leak through the prompt builder.
    const { verifierPrompt } = await import("@/lib/ai/prompts");
    const question = q("Q?", 2);
    const prompt = verifierPrompt.build("lesson", [question]);
    expect(prompt).not.toMatch(/correctIndex|answer key|explanation/i);
  });
});
