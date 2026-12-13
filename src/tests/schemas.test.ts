import { describe, expect, it } from "vitest";
import { LessonRequest, Outline, OutlineRequest, Quiz } from "@/lib/schemas";

const outline = {
  courseTitle: "How Stocks Work",
  summary: "A short intro.",
  lessons: [
    { title: "What is a stock", goal: "Define a stock." },
    { title: "Why companies sell", goal: "Explain why." },
    { title: "How prices move", goal: "Explain prices." },
  ],
};

describe("OutlineRequest", () => {
  it("trims and accepts a normal topic", () => {
    expect(OutlineRequest.parse({ topic: "  stocks  " }).topic).toBe("stocks");
  });

  it("rejects empty and whitespace-only topics", () => {
    expect(OutlineRequest.safeParse({ topic: "   " }).success).toBe(false);
  });

  it("rejects topics over 120 characters", () => {
    expect(OutlineRequest.safeParse({ topic: "a".repeat(121) }).success).toBe(
      false,
    );
  });
});

describe("Outline", () => {
  it("accepts 3-5 lessons", () => {
    expect(Outline.safeParse(outline).success).toBe(true);
  });

  it("rejects fewer than 3 lessons", () => {
    expect(
      Outline.safeParse({ ...outline, lessons: outline.lessons.slice(0, 2) })
        .success,
    ).toBe(false);
  });
});

describe("LessonRequest", () => {
  it("rejects an out-of-range lessonIndex", () => {
    expect(
      LessonRequest.safeParse({ topic: "stocks", outline, lessonIndex: 3 })
        .success,
    ).toBe(false);
  });
});

describe("Quiz", () => {
  const q = {
    question: "Q?",
    options: ["a", "b", "c", "d"],
    correctIndex: 0,
    explanation: "Because.",
  };

  it("accepts exactly 3 valid questions", () => {
    expect(Quiz.safeParse({ questions: [q, q, q] }).success).toBe(true);
  });

  it("rejects duplicate options", () => {
    const dup = { ...q, options: ["a", "a", "c", "d"] };
    expect(Quiz.safeParse({ questions: [dup, q, q] }).success).toBe(false);
  });
});
