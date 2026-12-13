import { describe, expect, it } from "vitest";
import { countWords, validateLesson } from "@/lib/validate";

const words = (n: number) => Array.from({ length: n }, () => "word").join(" ");

const goodLesson = `**What you'll learn:** how things work.

## First idea
${words(200)}

## Key takeaways
- one
- two
- three ${words(100)}`;

describe("validateLesson", () => {
  it("accepts a well-formed lesson", () => {
    expect(validateLesson(goodLesson)).toMatchObject({
      ok: true,
      problems: [],
    });
  });

  it("flags lessons that are too short", () => {
    const result = validateLesson("## Intro\nshort\n## Key takeaways\n- a");
    expect(result.problems).toContain("too_short");
  });

  it("flags lessons that are too long", () => {
    const result = validateLesson(`## A\n${words(800)}\n## Key takeaways`);
    expect(result.problems).toContain("too_long");
  });

  it("flags a missing ## subheading", () => {
    const result = validateLesson(`${words(400)} key takeaways`);
    expect(result.problems).toContain("no_subheading");
  });

  it("flags a missing Key takeaways section", () => {
    const result = validateLesson(`## Intro\n${words(400)}`);
    expect(result.problems).toEqual(["no_key_takeaways"]);
  });

  it("doesn't count Markdown symbols as words", () => {
    expect(countWords("## Hello **world** - item")).toBe(3);
  });
});
