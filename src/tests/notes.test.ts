import { describe, expect, it } from "vitest";
import {
  CHUNK_MAX,
  chunkNotes,
  selectRelevantChunks,
  stripCitations,
  validateCitations,
} from "@/lib/notes";

const para = (word: string, chars: number) =>
  `${word} `.repeat(Math.ceil(chars / (word.length + 1))).trim() + ".";

describe("chunkNotes", () => {
  it("returns nothing for empty notes", () => {
    expect(chunkNotes("   \n\n ")).toEqual([]);
  });

  it("numbers chunks N1, N2, …", () => {
    const notes = [
      para("alpha", 600),
      para("beta", 600),
      para("gamma", 600),
    ].join("\n\n");
    expect(chunkNotes(notes).map((c) => c.id)).toEqual(["N1", "N2", "N3"]);
  });

  it("groups short paragraphs into chunks of at least ~500 chars", () => {
    const notes = Array.from({ length: 10 }, (_, i) => para(`p${i}`, 150)).join(
      "\n\n",
    );
    const chunks = chunkNotes(notes);
    expect(chunks.length).toBeLessThan(10);
    for (const c of chunks.slice(0, -1)) {
      expect(c.text.length).toBeGreaterThanOrEqual(450);
      expect(c.text.length).toBeLessThanOrEqual(CHUNK_MAX);
    }
  });

  it("splits a huge paragraph (even without blank lines) under the max", () => {
    const bullets = Array.from(
      { length: 60 },
      (_, i) => `- point number ${i} about cells`,
    ).join("\n");
    const noBreaks = "word ".repeat(1000);
    for (const notes of [bullets, noBreaks]) {
      const chunks = chunkNotes(notes);
      expect(chunks.length).toBeGreaterThan(1);
      for (const c of chunks)
        expect(c.text.length).toBeLessThanOrEqual(CHUNK_MAX);
    }
  });

  it("is deterministic (client and server get the same ids)", () => {
    const notes = [para("one", 700), para("two", 300), para("three", 900)].join(
      "\n\n",
    );
    expect(chunkNotes(notes)).toEqual(chunkNotes(notes));
  });
});

describe("validateCitations", () => {
  const ids = new Set(["N1", "N2", "N3"]);

  it("keeps real citations and removes fake ones", () => {
    const result = validateCitations(
      "Cells divide [N2]. Mitochondria [N9] make energy [N1].",
      ids,
    );
    expect(result.text).toBe(
      "Cells divide [N2]. Mitochondria  make energy [N1].",
    );
    expect(result).toMatchObject({
      validCount: 2,
      badCount: 1,
      used: ["N2", "N1"],
    });
  });

  it("splits grouped citations and drops invalid ids inside them", () => {
    const result = validateCitations("Fact [N1, N7, N3].", ids);
    expect(result.text).toBe("Fact [N1][N3].");
    expect(result.badCount).toBe(1);
  });

  it("removes a citation group that is entirely fake", () => {
    expect(validateCitations("Claim [N42; N43].", ids).text).toBe("Claim .");
  });

  it("leaves normal brackets alone", () => {
    expect(validateCitations("Array [1, 2] and [Note]", ids).text).toBe(
      "Array [1, 2] and [Note]",
    );
  });
});

describe("stripCitations", () => {
  it("removes all citations from short text", () => {
    expect(stripCitations("Cell Biology [N1] Basics [N2, N3]")).toBe(
      "Cell Biology Basics",
    );
  });
});

describe("selectRelevantChunks", () => {
  const chunks = [
    {
      id: "N1",
      text: "Photosynthesis uses sunlight and chlorophyll. " + "x ".repeat(300),
    },
    {
      id: "N2",
      text: "The French Revolution began in 1789. " + "y ".repeat(300),
    },
    {
      id: "N3",
      text: "Chlorophyll absorbs light in chloroplasts. " + "z ".repeat(300),
    },
  ];

  it("returns everything when it fits the budget", () => {
    expect(selectRelevantChunks(chunks, "anything", 100_000)).toHaveLength(3);
  });

  it("picks matching chunks within the budget, in original order", () => {
    const picked = selectRelevantChunks(
      chunks,
      "How chlorophyll captures light",
      1_400,
    );
    expect(picked.map((c) => c.id)).toEqual(["N1", "N3"]);
  });

  it("always returns at least one chunk", () => {
    expect(selectRelevantChunks(chunks, "zzz", 10)).toHaveLength(1);
  });
});
