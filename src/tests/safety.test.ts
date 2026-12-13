import { describe, expect, it } from "vitest";
import { checkLinks, stripUrls } from "@/lib/safety";

describe("stripUrls", () => {
  it("removes bare URLs", () => {
    const r = stripUrls("Read more at https://example.com/fake-study today.");
    expect(r.text).toBe("Read more at today.");
    expect(r.removed).toBe(1);
  });

  it("keeps the text of Markdown links but drops the URL", () => {
    expect(stripUrls("See [the SEC guide](https://sec.gov/x).").text).toBe(
      "See the SEC guide.",
    );
  });

  it("removes Markdown images (no loading from AI URLs)", () => {
    expect(
      stripUrls("![a cell](https://img.example.com/c.png) Cells").text,
    ).toBe("a cell Cells");
  });

  it("removes www. links entirely", () => {
    const r = stripUrls("Try www.fakesite.com today.");
    expect(r.text).toBe("Try today.");
    expect(r.removed).toBe(1);
  });

  it("turns bare domains into plain names (Python.org → Python)", () => {
    const r = stripUrls(
      "Python.org’s tutorial and khanacademy.org/biology help.",
    );
    expect(r.text).toBe("Python’s tutorial and khanacademy help.");
    expect(r.removed).toBe(2);
  });

  it("leaves normal text, citations and abbreviations alone", () => {
    const text =
      "Cells divide [N2], e.g. in Node.js terms — not 3.5 billion years.";
    expect(stripUrls(text)).toEqual({ text, removed: 0 });
  });

  it("keeps our internal citation links intact", () => {
    expect(stripUrls("Fact [N1](#cite-N1).").text).toBe("Fact [N1](#cite-N1).");
  });
});

describe("checkLinks", () => {
  it("builds encoded Wikipedia and Google search URLs", () => {
    const [wiki, google] = checkLinks("What Is a Stock?", "how stocks work");
    expect(wiki.href).toBe(
      "https://en.wikipedia.org/w/index.php?search=What%20Is%20a%20Stock%3F",
    );
    expect(google.href).toBe(
      "https://www.google.com/search?q=What%20Is%20a%20Stock%3F%20how%20stocks%20work",
    );
  });

  it("can't be turned into a different site by the title", () => {
    const [wiki] = checkLinks("x&redirect=https://evil.com", "t");
    expect(new URL(wiki.href).hostname).toBe("en.wikipedia.org");
    expect(new URL(wiki.href).searchParams.get("search")).toBe(
      "x&redirect=https://evil.com",
    );
  });
});
