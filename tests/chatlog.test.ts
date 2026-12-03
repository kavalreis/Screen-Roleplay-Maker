import { describe, expect, it } from "vitest";
import { parseColorSegments, processText, stripTimestamp, wrapSegments } from "@/lib/chatlog";

describe("timestamp removal", () => {
  it("removes [HH:MM:SS] and keeps the message intact", () => {
    expect(stripTimestamp("[21:45:32] John_Doe says: Hello, how are you?")).toBe("John_Doe says: Hello, how are you?");
    expect(stripTimestamp("[21:45:35] Jane_Doe replies: I'm fine.")).toBe("Jane_Doe replies: I'm fine.");
  });
  it("supports HH:MM, parentheses, 12h and bare HH:MM:SS", () => {
    expect(stripTimestamp("[9:05] hi")).toBe("hi");
    expect(stripTimestamp("(21:45:32) hi")).toBe("hi");
    expect(stripTimestamp("[9:05 PM] hi")).toBe("hi");
    expect(stripTimestamp("21:45:32 hi")).toBe("hi");
  });
  it("keeps a leading colour code", () => {
    expect(stripTimestamp("{FF0000}[21:45:32] {FFFFFF}x")).toBe("{FF0000}{FFFFFF}x");
  });
  it("does not touch numbers that belong to the roleplay text", () => {
    expect(stripTimestamp("10:30 tomorrow we meet")).toBe("10:30 tomorrow we meet");
    expect(stripTimestamp("123 people came")).toBe("123 people came");
    expect(stripTimestamp("John says: [21:45:32] is the time")).toBe("John says: [21:45:32] is the time");
    expect(stripTimestamp("[25:61:00] invalid")).toBe("[25:61:00] invalid");
    expect(stripTimestamp("[13:00 PM] invalid")).toBe("[13:00 PM] invalid");
  });
  it("processText preserves order, never mutates the source and drops trailing blank lines", () => {
    const src = "[21:45:32] A\r\n[21:45:35] B\n\n\n";
    const out = processText(src, true);
    expect(out).toEqual(["A", "B"]);
    expect(processText(src, false)).toEqual(["[21:45:32] A", "[21:45:35] B"]);
    expect(src).toContain("[21:45:32]");
  });
});

describe("colour codes", () => {
  it("never emits the raw code and switches colour mid-line", () => {
    const s = parseColorSegments("{FF0000}red {00FF00}green", "#ffffff");
    expect(s).toEqual([
      { text: "red ", color: "#ff0000" },
      { text: "green", color: "#00ff00" },
    ]);
  });
  it("uses the default colour without codes and before the first code", () => {
    expect(parseColorSegments("plain", "#ffffff")).toEqual([{ text: "plain", color: "#ffffff" }]);
    expect(parseColorSegments("a{FF0000}b", "#ffffff")[0]).toEqual({ text: "a", color: "#ffffff" });
  });
  it("leaves non-hex braces alone", () => {
    expect(parseColorSegments("{hello} {12345}", "#fff")[0].text).toBe("{hello} {12345}");
  });
});

describe("word wrap", () => {
  const measure = (t: string) => t.length * 10;
  it("wraps by words and keeps colours", () => {
    const lines = wrapSegments([{ text: "aaa bbb ", color: "#f00" }, { text: "ccc", color: "#0f0" }], 70, measure);
    expect(lines.map((l) => l.map((s) => s.text).join(""))).toEqual(["aaa bbb", "ccc"]);
    expect(lines[1][0].color).toBe("#0f0");
  });
  it("breaks words longer than the width", () => {
    const lines = wrapSegments([{ text: "abcdefghij", color: "#fff" }], 40, measure);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.every((l) => l.reduce((a, s) => a + measure(s.text), 0) <= 40)).toBe(true);
  });
  it("is a no-op when maxWidth is 0", () => {
    const seg = [{ text: "x y z", color: "#fff" }];
    expect(wrapSegments(seg, 0, measure)).toEqual([seg]);
  });
});
