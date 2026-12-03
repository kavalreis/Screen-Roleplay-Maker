import { describe, expect, it } from "vitest";
import { createLayer, createProject, scaleLayout } from "@/lib/defaults";
import { computePlacement, describeFit } from "@/lib/imageFit";
import { dragDeltaToOffset, layoutLayer } from "@/lib/layout";
import { normalizeProject } from "@/lib/projectFile";
import { defaultFileName, sanitizeFileName } from "@/lib/format";
import { parsePresetsJson, exportPresetsJson, BUILTIN_PRESETS } from "@/lib/presets";
import { sniffImageType } from "@/lib/imageImport";

const measure = (t: string) => t.length * 10;

describe("layer layout (canvas pixel space)", () => {
  it("top chatlog sits at the top-left, bottom chatlog at the bottom-left", () => {
    const top = createLayer("top", { text: "hello", removeTimestamp: false });
    const bottom = createLayer("bottom", { text: "a\nb", removeTimestamp: false });
    const t = layoutLayer(top, top.styles.samp, 1000, 500, measure).rect;
    const b = layoutLayer(bottom, bottom.styles.samp, 1000, 500, measure).rect;
    expect(t.x).toBe(10);
    expect(t.y).toBe(10);
    expect(b.x).toBe(10);
    expect(b.y + b.h).toBe(500 - 10);
  });
  it("right / centre alignment and drag deltas", () => {
    const l = createLayer("extra", { text: "abcd", hAlign: "right", vAlign: "bottom", x: 5, y: 5 });
    const r = layoutLayer(l, l.styles.samp, 100, 100, measure).rect;
    expect(r.x + r.w).toBe(95);
    expect(dragDeltaToOffset({ hAlign: "right", vAlign: "bottom" }, 10, 10)).toEqual({ x: -10, y: -10 });
    expect(dragDeltaToOffset({ hAlign: "left", vAlign: "top" }, 10, 10)).toEqual({ x: 10, y: 10 });
  });
  it("scaling the canvas keeps proportions", () => {
    const p = createProject();
    const half = scaleLayout(p, 540);
    expect(half.layers[0].styles.samp.fontSize).toBe(Math.round(p.layers[0].styles.samp.fontSize / 2));
    expect(half.layers[0].x).toBe(5);
  });
});

describe("image fit", () => {
  it("same size = 1:1 copy, no scaling", () => {
    const p = computePlacement(1920, 1080, 1920, 1080, "fit");
    expect(p).toMatchObject({ dx: 0, dy: 0, dw: 1920, dh: 1080, scale: 1 });
    expect(describeFit(1920, 1080, 1920, 1080, "fit").resampled).toBe(false);
  });
  it("fit letterboxes, fill crops, original keeps native pixels", () => {
    const fit = computePlacement(800, 600, 1920, 1080, "fit");
    expect(fit.dh).toBe(1080);
    expect(fit.dx).toBeGreaterThan(0);
    const fill = computePlacement(800, 600, 1920, 1080, "fill");
    expect(fill.dw).toBe(1920);
    expect(fill.dy).toBeLessThan(0);
    const orig = computePlacement(800, 600, 1920, 1080, "original");
    expect([orig.dw, orig.dh, orig.scale]).toEqual([800, 600, 1]);
    expect(describeFit(800, 600, 1920, 1080, "fill").notes.join(" ")).toMatch(/cropped/);
    expect(describeFit(800, 600, 1920, 1080, "original").notes.join(" ")).toMatch(/empty space/);
  });
});

describe("project / preset / file helpers", () => {
  it("normalizeProject repairs garbage input", () => {
    const p = normalizeProject({ canvas: { width: 999999, height: "x" }, layers: [{ kind: "bogus" }, null] });
    expect(p.canvas.width).toBe(8192);
    expect(p.layers.filter((l) => l.kind === "top")).toHaveLength(1);
    expect(p.layers.filter((l) => l.kind === "bottom")).toHaveLength(1);
    expect(normalizeProject(null).version).toBe(1);
  });
  it("file names", () => {
    expect(defaultFileName(new Date(2026, 11, 2, 21, 45, 3))).toBe("SSRP_Screenshot_20261202_214503");
    expect(sanitizeFileName("a/b:c.png", "x")).toBe("a_b_c");
    expect(sanitizeFileName("   ", "fallback")).toBe("fallback");
  });
  it("preset JSON round trip", () => {
    const json = exportPresetsJson(BUILTIN_PRESETS.slice(0, 2));
    const back = parsePresetsJson(json);
    expect(back).toHaveLength(2);
    expect(back[0].id).not.toBe(BUILTIN_PRESETS[0].id);
    expect(() => parsePresetsJson("{}")).toThrow();
    expect(() => parsePresetsJson("nope")).toThrow();
  });
  it("magic-byte sniffing rejects non-images", () => {
    expect(sniffImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]))).toBe("image/png");
    expect(sniffImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffImageType(new TextEncoder().encode("MZ executable"))).toBeNull();
  });
});
