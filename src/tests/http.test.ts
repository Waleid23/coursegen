import { describe, expect, it } from "vitest";
import { MAX_BODY_CHARS, readJson } from "@/lib/http";

const post = (body: string) =>
  new Request("http://x", { method: "POST", body });

describe("readJson", () => {
  it("parses a normal JSON body", async () => {
    expect(await readJson(post('{"topic":"x"}'))).toEqual({
      ok: true,
      body: { topic: "x" },
    });
  });

  it("rejects bodies over the size limit with 413", async () => {
    const result = await readJson(post(`"${"a".repeat(MAX_BODY_CHARS)}"`));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.response.status).toBe(413);
  });

  it("rejects invalid JSON with 400", async () => {
    const result = await readJson(post("{nope"));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.response.status).toBe(400);
  });
});
