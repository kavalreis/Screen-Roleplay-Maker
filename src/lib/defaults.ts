import { defaultPlacement } from "./layout";
import { DEFAULT_ME_COLOR } from "./lineRules";
import type { LayerKind, Mode, Project, TextLayer, TextStyle } from "./types";

export const DEFAULT_FONT = "Arimo";
export const REF_HEIGHT = 1080;

export const RESOLUTION_PRESETS: { label: string; w: number; h: number }[] = [
  { label: "1920 × 1080", w: 1920, h: 1080 },
  { label: "1600 × 900", w: 1600, h: 900 },
  { label: "1366 × 768", w: 1366, h: 768 },
  { label: "1280 × 720", w: 1280, h: 720 },
  { label: "2560 × 1440", w: 2560, h: 1440 },
  { label: "800 × 600 (SA-MP classic)", w: 800, h: 600 },
];

/** SA-MP chat: bold white text with a hard dark outline, tight lines, no background box. */
export function defaultSampStyle(): TextStyle {
  return {
    fontFamily: DEFAULT_FONT,
    fontSize: 22,
    bold: true,
    lineHeight: 1.18,
    letterSpacing: 0,
    color: "#ffffff",
    meColor: DEFAULT_ME_COLOR,
    opacity: 1,
    shadow: { enabled: false, offsetX: 1, offsetY: 1, color: "#000000" },
    outline: { enabled: true, width: 2, color: "#000000" },
  };
}

/** GTA V RP: clean, customisable look (soft drop shadow, no heavy outline). Server presets refine this. */
export function defaultGtavStyle(): TextStyle {
  return {
    fontFamily: DEFAULT_FONT,
    fontSize: 24,
    bold: false,
    lineHeight: 1.3,
    letterSpacing: 0,
    color: "#ffffff",
    meColor: DEFAULT_ME_COLOR,
    opacity: 1,
    shadow: { enabled: true, offsetX: 2, offsetY: 2, color: "#000000" },
    outline: { enabled: false, width: 1, color: "#000000" },
  };
}

export function defaultStyles(): Record<Mode, TextStyle> {
  return { samp: defaultSampStyle(), gtav: defaultGtavStyle() };
}

export function uid(prefix = "l"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`;
}

const SAMPLE_TOP = [
  "[21:45:32] John_Doe says: Hello, how are you?",
  "[21:45:35] Jane_Doe says: I'm fine, thank you.",
  "[21:45:40] * John_Doe nods and smiles.",
].join("\n");

const SAMPLE_BOTTOM = [
  "[21:45:44] {FF0000}Warning:{FFFFFF} this is sample text. Clear it and paste your own chatlog.",
].join("\n");

export function createLayer(kind: LayerKind, overrides: Partial<TextLayer> = {}): TextLayer {
  const placement = defaultPlacement(kind, 10);
  const base: TextLayer = {
    id: kind === "extra" ? uid("t") : kind,
    kind,
    name: kind === "top" ? "Top Chatlog" : kind === "bottom" ? "Bottom Chatlog" : "Additional Text",
    text: kind === "top" ? SAMPLE_TOP : kind === "bottom" ? SAMPLE_BOTTOM : "Custom text",
    visible: true,
    locked: false,
    ...placement,
    lineSpacing: 0,
    maxWidth: 0,
    removeTimestamp: kind !== "extra",
    meDetect: true,
    styles: defaultStyles(),
  };
  return { ...base, ...overrides };
}

export function createProject(): Project {
  return {
    version: 1,
    name: "Untitled SSRP",
    mode: "samp",
    canvas: {
      width: 1920,
      height: 1080,
      fitMode: "fit",
      lockAspect: true,
      aspectRatio: 1920 / 1080,
      bgColor: "#101014",
      transparent: false,
      imageOffsetX: 0,
      imageOffsetY: 0,
    },
    background: { visible: true, locked: false },
    layers: [createLayer("top"), createLayer("bottom")],
    export: { format: "png", quality: 0.92, fileName: "" },
    layoutRefHeight: REF_HEIGHT,
  };
}

/** Scales the size-dependent numbers of one style by `ratio` (font size, outline, shadow offset, spacing). */
export function scaleStyle(s: TextStyle, ratio: number): TextStyle {
  const r = (n: number) => Math.round(n * ratio * 10) / 10;
  return {
    ...s,
    fontSize: Math.max(4, Math.round(s.fontSize * ratio)),
    letterSpacing: r(s.letterSpacing),
    shadow: { ...s.shadow, offsetX: r(s.shadow.offsetX), offsetY: r(s.shadow.offsetY) },
    outline: { ...s.outline, width: Math.max(s.outline.enabled ? 0.5 : 0, r(s.outline.width)) },
  };
}

/** Scale every size-dependent number so the layout keeps its proportions on a different canvas height. */
export function scaleLayout(project: Project, newHeight: number): Project {
  const ratio = newHeight / project.layoutRefHeight;
  if (!isFinite(ratio) || ratio <= 0 || Math.abs(ratio - 1) < 1e-6) {
    return { ...project, layoutRefHeight: newHeight };
  }
  const r = (n: number) => Math.round(n * ratio * 10) / 10;
  return {
    ...project,
    layoutRefHeight: newHeight,
    layers: project.layers.map((l) => ({
      ...l,
      x: Math.round(l.x * ratio),
      y: Math.round(l.y * ratio),
      lineSpacing: r(l.lineSpacing),
      maxWidth: l.maxWidth > 0 ? Math.round(l.maxWidth * ratio) : 0,
      styles: { samp: scaleStyle(l.styles.samp, ratio), gtav: scaleStyle(l.styles.gtav, ratio) },
    })),
  };
}
