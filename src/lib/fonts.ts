import { idbGet, idbSet } from "./storage";
import type { Project } from "./types";

export interface FontOption {
  label: string;
  family: string;
  note?: string;
}

/** Arimo is bundled locally (open licence, metric-compatible with Arial). It is a SUBSTITUTE, not the original SA-MP font file. */
export const BUILTIN_FONTS: FontOption[] = [
  { label: "Arimo (bundled, Arial-like substitute)", family: "Arimo" },
  { label: "VT323 (bundled, pixel monospace)", family: "VT323" },
  { label: "Share Tech Mono (bundled)", family: "Share Tech Mono" },
  { label: "Courier New", family: "Courier New" },
  { label: "System monospace", family: "monospace" },
  { label: "Segoe UI / system sans", family: "sans-serif" },
  { label: "Georgia / system serif", family: "serif" },
];

const FONT_KEY = "custom-fonts";
interface StoredFont {
  family: string;
  data: ArrayBuffer;
}

const MAX_FONT_BYTES = 10 * 1024 * 1024;

export function fontFamilyFromFileName(name: string): string {
  return name.replace(/\.(ttf|otf|woff2?)$/i, "").replace(/[^\w\- ]+/g, " ").trim() || "Custom Font";
}

export async function addFontFile(file: File): Promise<string> {
  if (!/\.(ttf|otf|woff2?)$/i.test(file.name)) throw new Error("Use a .ttf, .otf, .woff or .woff2 font file.");
  if (file.size > MAX_FONT_BYTES) throw new Error("Font file is larger than 10 MB.");
  const data = await file.arrayBuffer();
  const family = fontFamilyFromFileName(file.name);
  const face = new FontFace(family, data);
  await face.load();
  document.fonts.add(face);
  const stored = ((await idbGet<StoredFont[]>(FONT_KEY)) ?? []).filter((f) => f.family !== family);
  stored.push({ family, data });
  await idbSet(FONT_KEY, stored);
  return family;
}

/** Re-registers fonts the user loaded in earlier sessions. Returns their family names. */
export async function restoreCustomFonts(): Promise<string[]> {
  try {
    const stored = (await idbGet<StoredFont[]>(FONT_KEY)) ?? [];
    const names: string[] = [];
    for (const f of stored) {
      try {
        const face = new FontFace(f.family, f.data);
        await face.load();
        document.fonts.add(face);
        names.push(f.family);
      } catch {
        /* skip a corrupt font */
      }
    }
    return names;
  } catch {
    return [];
  }
}

/** Makes sure every font used by the project is loaded before it is painted (canvas does not wait for web fonts). */
export async function ensureProjectFonts(project: Project): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return;
  const jobs: Promise<unknown>[] = [];
  for (const layer of project.layers) {
    for (const mode of ["samp", "gtav"] as const) {
      const s = layer.styles[mode];
      const weight = s.bold ? "bold" : "normal";
      jobs.push(document.fonts.load(`${weight} ${Math.max(8, s.fontSize)}px "${s.fontFamily}"`, layer.text || "A").catch(() => []));
    }
  }
  await Promise.all(jobs);
}
