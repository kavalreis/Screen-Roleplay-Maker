import { defaultGtavStyle, defaultSampStyle, REF_HEIGHT, scaleStyle, uid } from "./defaults";
import { normalizeStyle } from "./projectFile";
import type { Mode, TextStyle } from "./types";

/**
 * A style preset. Sizes are stored at a 1080px-high reference canvas and are scaled when applied,
 * so one preset works on any resolution.
 */
export interface StylePreset {
  id: string;
  name: string;
  mode: Mode;
  /** Free-text server / community label (GTA V RP servers all look different). */
  server: string;
  builtin?: boolean;
  style: TextStyle;
  lineSpacing: number;
  maxWidth: number;
}

const samp = defaultSampStyle();
const gtav = defaultGtavStyle();

export const BUILTIN_PRESETS: StylePreset[] = [
  {
    id: "b-samp-classic",
    name: "SA-MP Classic",
    mode: "samp",
    server: "",
    builtin: true,
    style: samp,
    lineSpacing: 0,
    maxWidth: 0,
  },
  {
    id: "b-samp-soft",
    name: "SA-MP Soft Outline",
    mode: "samp",
    server: "",
    builtin: true,
    style: { ...samp, outline: { enabled: true, width: 1.5, color: "#000000" }, shadow: { enabled: true, offsetX: 1, offsetY: 1, color: "#000000" } },
    lineSpacing: 0,
    maxWidth: 0,
  },
  {
    id: "b-samp-pixel",
    name: "SA-MP Pixel (VT323)",
    mode: "samp",
    server: "",
    builtin: true,
    style: { ...samp, fontFamily: "VT323", bold: false, fontSize: 26, lineHeight: 1.0, outline: { enabled: true, width: 2, color: "#000000" } },
    lineSpacing: 0,
    maxWidth: 0,
  },
  {
    id: "b-gtav-clean",
    name: "GTA V RP Clean Shadow",
    mode: "gtav",
    server: "Generic",
    builtin: true,
    style: gtav,
    lineSpacing: 0,
    maxWidth: 0,
  },
  {
    id: "b-gtav-outline",
    name: "GTA V RP Bold Outline",
    mode: "gtav",
    server: "Generic",
    builtin: true,
    style: { ...gtav, bold: true, lineHeight: 1.2, shadow: { ...gtav.shadow, enabled: false }, outline: { enabled: true, width: 2, color: "#000000" } },
    lineSpacing: 0,
    maxWidth: 0,
  },
  {
    id: "b-gtav-console",
    name: "GTA V RP Console (mono)",
    mode: "gtav",
    server: "Generic",
    builtin: true,
    style: { ...gtav, fontFamily: "Share Tech Mono", fontSize: 22, lineHeight: 1.25, outline: { enabled: true, width: 1, color: "#000000" } },
    lineSpacing: 0,
    maxWidth: 0,
  },
];

const KEY = "ssrp-user-presets";

export function loadUserPresets(): StylePreset[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    return sanitizePresets(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveUserPresets(list: StylePreset[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.filter((p) => !p.builtin)));
  } catch {
    /* storage full / blocked: presets stay in memory for this session */
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function sanitizePresets(raw: unknown): StylePreset[] {
  if (!Array.isArray(raw)) return [];
  const out: StylePreset[] = [];
  for (const r of raw.slice(0, 200)) {
    if (!isObj(r)) continue;
    const mode: Mode = r.mode === "gtav" ? "gtav" : "samp";
    const base = mode === "gtav" ? gtav : samp;
    out.push({
      id: typeof r.id === "string" && r.id ? r.id.slice(0, 40) : uid("p"),
      name: typeof r.name === "string" && r.name.trim() ? r.name.slice(0, 60) : "Imported preset",
      mode,
      server: typeof r.server === "string" ? r.server.slice(0, 60) : "",
      style: normalizeStyle(r.style, base),
      lineSpacing: typeof r.lineSpacing === "number" && isFinite(r.lineSpacing) ? Math.max(-50, Math.min(200, r.lineSpacing)) : 0,
      maxWidth: typeof r.maxWidth === "number" && isFinite(r.maxWidth) ? Math.max(0, Math.min(8192, r.maxWidth)) : 0,
    });
  }
  return out;
}

export function exportPresetsJson(list: StylePreset[]): string {
  return JSON.stringify(
    { format: "ssrp-presets", version: 1, presets: list.map(({ builtin, ...p }) => p) },
    null,
    2
  );
}

/** Imported presets always get fresh ids so they can never overwrite built-in or existing ones. */
export function parsePresetsJson(text: string): StylePreset[] {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error("This file is not valid JSON.");
  }
  const list = isObj(json) && json.format === "ssrp-presets" ? json.presets : Array.isArray(json) ? json : null;
  if (!list) throw new Error("This is not an SSRP preset file.");
  const presets = sanitizePresets(list).map((p) => ({ ...p, id: uid("p") }));
  if (presets.length === 0) throw new Error("No presets found in this file.");
  return presets;
}

/** Style/spacing of a preset scaled to the current canvas height. */
export function presetForCanvas(p: StylePreset, canvasHeight: number) {
  const ratio = canvasHeight / REF_HEIGHT;
  return {
    style: scaleStyle(p.style, ratio),
    lineSpacing: Math.round(p.lineSpacing * ratio * 10) / 10,
    maxWidth: p.maxWidth > 0 ? Math.round(p.maxWidth * ratio) : 0,
  };
}

/** Normalises a live style back to the 1080px reference before it is stored in a preset. */
export function styleToReference(style: TextStyle, canvasHeight: number): TextStyle {
  return scaleStyle(style, REF_HEIGHT / canvasHeight);
}
