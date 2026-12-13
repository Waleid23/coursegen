import { beforeEach, describe, expect, it } from "vitest";
import { clientIp, memoryLimit, resetMemoryLimits } from "@/lib/ratelimit";

const HOUR = 60 * 60 * 1000;

describe("memoryLimit", () => {
  beforeEach(() => resetMemoryLimits());

  it("allows 5 per hour and blocks the 6th with a reset time", () => {
    const t0 = 1_000_000;
    for (let i = 0; i < 5; i++) {
      expect(memoryLimit("ip", 5, t0 + i * 1000).success).toBe(true);
    }
    const sixth = memoryLimit("ip", 5, t0 + 10_000);
    expect(sixth.success).toBe(false);
    expect(sixth.reset).toBe(t0 + HOUR); // when the first one expires
  });

  it("slides: allows again once the oldest request is an hour old", () => {
    const t0 = 1_000_000;
    for (let i = 0; i < 5; i++) memoryLimit("ip", 5, t0 + i);
    expect(memoryLimit("ip", 5, t0 + HOUR + 1).success).toBe(true);
  });

  it("tracks each key separately", () => {
    for (let i = 0; i < 5; i++) memoryLimit("a", 5, i);
    expect(memoryLimit("b", 5, 10).success).toBe(true);
  });
});

describe("clientIp", () => {
  const req = (headers: Record<string, string>) =>
    new Request("http://x", { headers });

  it("uses the first x-forwarded-for address", () => {
    expect(clientIp(req({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }))).toBe(
      "1.2.3.4",
    );
  });

  it("falls back to x-real-ip, then 'unknown'", () => {
    expect(clientIp(req({ "x-real-ip": "5.6.7.8" }))).toBe("5.6.7.8");
    expect(clientIp(req({}))).toBe("unknown");
  });
});
