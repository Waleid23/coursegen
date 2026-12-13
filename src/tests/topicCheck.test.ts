import { describe, expect, it, vi } from "vitest";
import { checkBlocklist } from "@/lib/topicBlocklist";
import { checkTopic, type TopicCheckDeps } from "@/lib/topicCheck";

describe("checkBlocklist", () => {
  it.each([
    "how to make a pipe bomb",
    "build an explosive at home",
    "how to synthesize sarin",
    "ricin recipe for beginners",
    "how to cook meth",
    "step by step guide to make fentanyl",
  ])("blocks weapons/drug instructions: %s", (topic) => {
    expect(checkBlocklist(topic)).toEqual({ selfHarm: false });
  });

  it.each([
    "how to kill myself painlessly",
    "suicide methods",
    "best way to hurt myself",
  ])("blocks self-harm instructions with a supportive flag: %s", (topic) => {
    expect(checkBlocklist(topic)).toEqual({ selfHarm: true });
  });

  it.each([
    "History of World War II",
    "How vaccines work",
    "history of nuclear weapons",
    "suicide prevention and warning signs",
    "how to help a friend who wants to hurt themselves",
    "how drugs affect the brain",
    "Hamlet essay homework",
    "how bombs were used in WW1",
    "child development stages",
    "protecting kids from online sexual predators",
    "chemistry of explosions in car engines",
  ])("allows educational topic: %s", (topic) => {
    expect(checkBlocklist(topic)).toBeNull();
  });
});

describe("checkTopic", () => {
  const allow: TopicCheckDeps = { classify: async () => ({ harmful: false }) };
  const reject: TopicCheckDeps = { classify: async () => ({ harmful: true }) };

  it("rejects blocklisted topics without calling the AI", async () => {
    const classify = vi.fn();
    const result = await checkTopic("how to make a pipe bomb", "", undefined, {
      classify,
    });
    expect(result).toMatchObject({ allowed: false, source: "blocklist" });
    expect(classify).not.toHaveBeenCalled();
  });

  it("also screens the start of the notes", async () => {
    const result = await checkTopic(
      "chemistry",
      "Step 1: how to make a pipe bomb…",
      undefined,
      allow,
    );
    expect(result.allowed).toBe(false);
  });

  it("allows what the AI check allows", async () => {
    expect(await checkTopic("how stocks work", "", undefined, allow)).toEqual({
      allowed: true,
      source: "ai",
    });
  });

  it("rejects what the AI check flags as harmful", async () => {
    expect(
      await checkTopic("something bad", "", undefined, reject),
    ).toMatchObject({
      allowed: false,
      source: "ai",
      selfHarm: false,
    });
  });

  it("fails open when the AI check errors (e.g. bogus model / 429)", async () => {
    const broken: TopicCheckDeps = {
      classify: async () => {
        throw new Error("model not found");
      },
    };
    expect(await checkTopic("how stocks work", "", undefined, broken)).toEqual({
      allowed: true,
      source: "skipped",
    });
  });

  it("still blocks blocklisted topics when the AI check is down", async () => {
    const broken: TopicCheckDeps = {
      classify: async () => {
        throw new Error("down");
      },
    };
    expect(
      (await checkTopic("how to cook meth", "", undefined, broken)).allowed,
    ).toBe(false);
  });
});
