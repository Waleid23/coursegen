import type { GeneratedQuestion, QuizQuestion } from "@/lib/schemas";

/**
 * Shuffles a question's options and updates correctIndex to match.
 * Models tend to put the right answer first; shuffling removes that pattern.
 */
export function shuffleOptions<T extends GeneratedQuestion>(
  q: T,
  random: () => number = Math.random,
): T {
  const order = q.options.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return {
    ...q,
    options: order.map((i) => q.options[i]),
    correctIndex: order.indexOf(q.correctIndex),
  };
}

export type VerifyDeps = {
  /**
   * The verifier's pick for each question (one call for the batch), or null
   * entries if the verifier call itself failed.
   */
  verify: (questions: GeneratedQuestion[]) => Promise<(number | null)[]>;
  /** A replacement question (already shuffled). Throws on failure. */
  regenerate: (
    rejected: GeneratedQuestion,
    keep: GeneratedQuestion[],
  ) => Promise<GeneratedQuestion>;
};

export type VerifyStats = {
  /** Verifier agreed on the first check. */
  agreedFirstTry: number;
  /** Disagreed, but the regenerated question passed. */
  fixedByRegeneration: number;
  /** Still disagreed after regenerating: shown with a warning. */
  flagged: number;
  /** Verifier unavailable: question kept as-is. */
  unverified: number;
};

/**
 * Checks each question's answer key with an independent model that doesn't
 * see the key. On disagreement: regenerate that question once; if the
 * verifier still disagrees, keep it but flag it for the user.
 */
export async function verifyQuiz(
  questions: GeneratedQuestion[],
  deps: VerifyDeps,
): Promise<{ questions: QuizQuestion[]; stats: VerifyStats }> {
  const stats: VerifyStats = {
    agreedFirstTry: 0,
    fixedByRegeneration: 0,
    flagged: 0,
    unverified: 0,
  };

  const firstPicks = await deps.verify(questions);
  const result: QuizQuestion[] = [...questions];

  // Regenerate disagreements one at a time so replacements don't duplicate.
  for (let i = 0; i < questions.length; i++) {
    const pick = firstPicks[i];
    if (pick === null) {
      stats.unverified++;
      continue;
    }
    if (pick === questions[i].correctIndex) {
      stats.agreedFirstTry++;
      continue;
    }

    const keep = result.filter((_, j) => j !== i);
    let replacement: GeneratedQuestion;
    try {
      replacement = await deps.regenerate(questions[i], keep);
    } catch {
      result[i] = { ...questions[i], flagged: true };
      stats.flagged++;
      continue;
    }

    const [secondPick = null] = await deps.verify([replacement]);
    if (secondPick === null) {
      result[i] = replacement;
      stats.unverified++;
    } else if (secondPick === replacement.correctIndex) {
      result[i] = replacement;
      stats.fixedByRegeneration++;
    } else {
      result[i] = { ...replacement, flagged: true };
      stats.flagged++;
    }
  }

  return { questions: result, stats };
}
