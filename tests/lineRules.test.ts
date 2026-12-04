import { describe, expect, it } from "vitest";
import { classifyLine, DEFAULT_ME_COLOR } from "@/lib/lineRules";
import { createLayer, defaultSampStyle } from "@/lib/defaults";
import { layoutLayer } from "@/lib/layout";

const on = { me: true };
const measure = (t: string) => t.length * 10;
const ME = DEFAULT_ME_COLOR;

describe("/me detection rules", () => {
  it("Test 1: '* ' at the start is /me and the * is kept", () => {
    expect(classifyLine("* John Doe opens the door.", on)).toEqual({ text: "* John Doe opens the door.", role: "me" });
  });
  it("Test 2: * in the middle of a line is not /me", () => {
    expect(classifyLine("John Doe says: Hello *world.", on)).toEqual({ text: "John Doe says: Hello *world.", role: null });
  });
  it("Test 3: leading spaces are ignored", () => {
    expect(classifyLine("   * John Doe takes a seat.", on)).toEqual({ text: "   * John Doe takes a seat.", role: "me" });
    expect(classifyLine("\t*John Doe takes a seat.", on).role).toBe("me");
  });
  it("Test 4: John Doe says: *Hello. is untouched", () => {
    expect(classifyLine("John Doe says: *Hello.", on)).toEqual({ text: "John Doe says: *Hello.", role: null });
  });
  it("*Austin (no space), '* Austin' and indented lines are all /me and returned byte-for-byte", () => {
    for (const l of ["*Austin Barney opens the door.", "* Austin Barney opens the door.", "  *  Austin Barney opens the door.", "\t* Austin"]) {
      expect(classifyLine(l, on)).toEqual({ text: l, role: "me" });
    }
  });
  it("keeps the text after the marker exactly (including inner * and spaces)", () => {
    expect(classifyLine("* John  Doe *waves* at  you", on).text).toBe("* John  Doe *waves* at  you");
  });
  it("does not treat '**', a lone '*' or '*' + spaces as a marker", () => {
    expect(classifyLine("** hello", on).role).toBeNull();
    expect(classifyLine("***", on)).toEqual({ text: "***", role: null });
    expect(classifyLine("*", on)).toEqual({ text: "*", role: null });
    expect(classifyLine("*   ", on)).toEqual({ text: "*   ", role: null });
  });
  it("is compatible with a leading colour code", () => {
    expect(classifyLine("{FF0000}* John waves", on)).toEqual({ text: "{FF0000}* John waves", role: "me" });
  });
  it("disabled: every line is left exactly as typed", () => {
    expect(classifyLine("* John Doe opens the door.", { me: false })).toEqual({ text: "* John Doe opens the door.", role: null });
    expect(classifyLine("* John", {})).toEqual({ text: "* John", role: null });
  });
});

describe("/me in the layout pipeline", () => {
  const style = defaultSampStyle();
  const run = (text: string, over: Partial<Parameters<typeof createLayer>[1]> = {}) =>
    layoutLayer(createLayer("top", { text, ...over }), style, 1920, 1080, measure).lines.map((l) => l.map((s) => ({ t: s.text, c: s.color })));

  it("colours only /me lines, keeps the * and never adds '/me'", () => {
    const lines = run("* John Doe takes a cigarette.\n* John Doe lights it.\nJohn Doe says: Hello, how are you?", { removeTimestamp: false });
    expect(lines[0]).toEqual([{ t: "* John Doe takes a cigarette.", c: ME }]);
    expect(lines[1]).toEqual([{ t: "* John Doe lights it.", c: ME }]);
    expect(lines[2]).toEqual([{ t: "John Doe says: Hello, how are you?", c: style.color }]);
    expect(JSON.stringify(lines)).not.toContain("/me");
  });
  it("Test 5: timestamp removal first, then /me detection", () => {
    expect(run("[21:30:15] * John Doe opens the door.", { removeTimestamp: true })[0]).toEqual([{ t: "* John Doe opens the door.", c: ME }]);
  });
  it("whole /me line incl. the * gets the /me colour; spacing is preserved", () => {
    expect(run("*Austin pushes the door.\n  * Austin closes it.", { removeTimestamp: false }).map((l) => l[0])).toEqual([
      { t: "*Austin pushes the door.", c: ME },
      { t: "  * Austin closes it.", c: ME },
    ]);
  });
  it("timestamp removal keeps the * (no space after it)", () => {
    expect(run("[21:30:15] *Austin opens the door.", { removeTimestamp: true })[0]).toEqual([{ t: "*Austin opens the door.", c: ME }]);
  });
  it("with timestamp removal OFF a timestamped line is not /me (marker not at line start)", () => {
    expect(run("[21:30:15] * John Doe opens the door.", { removeTimestamp: false })[0]).toEqual([{ t: "[21:30:15] * John Doe opens the door.", c: style.color }]);
  });
  it("inline colour codes override /me colour from that point on", () => {
    expect(run("* John {FF0000}bleeds", { removeTimestamp: false })[0]).toEqual([
      { t: "* John ", c: ME },
      { t: "bleeds", c: "#ff0000" },
    ]);
  });
  it("a custom /me colour is used", () => {
    const l = layoutLayer(createLayer("top", { text: "* hi", removeTimestamp: false }), { ...style, meColor: "#00ff00" }, 800, 600, measure);
    expect(l.lines[0][0].color).toBe("#00ff00");
  });
  it("wrapped /me lines keep the /me colour on every row", () => {
    const l = layoutLayer(createLayer("top", { text: "* aaa bbb ccc ddd", removeTimestamp: false, maxWidth: 70 }), style, 800, 600, measure);
    expect(l.lines.length).toBeGreaterThan(1);
    expect(l.lines.every((row) => row.every((s) => s.color === ME))).toBe(true);
  });
  it("disabling detection shows * again in the normal colour", () => {
    expect(run("* John Doe opens the door.", { removeTimestamp: false, meDetect: false })[0]).toEqual([{ t: "* John Doe opens the door.", c: style.color }]);
  });
  it("never mutates the source text", () => {
    const layer = createLayer("top", { text: "* keep me", removeTimestamp: false });
    layoutLayer(layer, style, 800, 600, measure);
    expect(layer.text).toBe("* keep me");
  });
});
