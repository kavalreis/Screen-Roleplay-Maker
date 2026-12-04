import { createLayer, createProject, defaultStyles } from "./defaults";
import { clamp } from "./format";
import { MAX_CANVAS, MIN_CANVAS, type Mode, type Project, type TextLayer, type TextStyle } from "./types";

const HEX = /^#[0-9a-fA-F]{6}$/;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown, d: number, min = -1e6, max = 1e6) => (typeof v === "number" && isFinite(v) ? clamp(v, min, max) : d);
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const str = (v: unknown, d: string) => (typeof v === "string" ? v : d);
const hex = (v: unknown, d: string) => (typeof v === "string" && HEX.test(v) ? v.toLowerCase() : d);
const oneOf = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);

export function normalizeStyle(raw: unknown, d: TextStyle): TextStyle {
  const r = isObj(raw) ? raw : {};
  const sh = isObj(r.shadow) ? r.shadow : {};
  const ol = isObj(r.outline) ? r.outline : {};
  return {
    fontFamily: str(r.fontFamily, d.fontFamily).slice(0, 80),
    fontSize: num(r.fontSize, d.fontSize, 4, 400),
    bold: bool(r.bold, d.bold),
    lineHeight: num(r.lineHeight, d.lineHeight, 0.5, 4),
    letterSpacing: num(r.letterSpacing, d.letterSpacing, -20, 50),
    color: hex(r.color, d.color),
    meColor: hex(r.meColor, d.meColor),
    opacity: num(r.opacity, d.opacity, 0, 1),
    shadow: {
      enabled: bool(sh.enabled, d.shadow.enabled),
      offsetX: num(sh.offsetX, d.shadow.offsetX, -100, 100),
      offsetY: num(sh.offsetY, d.shadow.offsetY, -100, 100),
      color: hex(sh.color, d.shadow.color),
    },
    outline: {
      enabled: bool(ol.enabled, d.outline.enabled),
      width: num(ol.width, d.outline.width, 0, 50),
      color: hex(ol.color, d.outline.color),
    },
  };
}

function normalizeLayer(raw: unknown, fallbackKind: TextLayer["kind"]): TextLayer {
  const r = isObj(raw) ? raw : {};
  const kind = oneOf(r.kind, ["top", "bottom", "extra"] as const, fallbackKind);
  const d = createLayer(kind);
  const st = isObj(r.styles) ? r.styles : {};
  const defs = defaultStyles();
  return {
    id: str(r.id, d.id).slice(0, 40),
    kind,
    name: str(r.name, d.name).slice(0, 60),
    text: str(r.text, d.text),
    visible: bool(r.visible, true),
    locked: bool(r.locked, false),
    x: num(r.x, d.x),
    y: num(r.y, d.y),
    hAlign: oneOf(r.hAlign, ["left", "center", "right"] as const, d.hAlign),
    vAlign: oneOf(r.vAlign, ["top", "middle", "bottom"] as const, d.vAlign),
    lineSpacing: num(r.lineSpacing, 0, -50, 200),
    maxWidth: num(r.maxWidth, 0, 0, MAX_CANVAS),
    removeTimestamp: bool(r.removeTimestamp, d.removeTimestamp),
    meDetect: bool(r.meDetect, d.meDetect),
    styles: {
      samp: normalizeStyle(st.samp, defs.samp),
      gtav: normalizeStyle(st.gtav, defs.gtav),
    } as Record<Mode, TextStyle>,
  };
}

/** Accepts unknown JSON (older/foreign/damaged project) and returns a fully valid Project. */
export function normalizeProject(raw: unknown): Project {
  const d = createProject();
  const r = isObj(raw) ? raw : {};
  const c = isObj(r.canvas) ? r.canvas : {};
  const w = Math.round(num(c.width, d.canvas.width, MIN_CANVAS, MAX_CANVAS));
  const h = Math.round(num(c.height, d.canvas.height, MIN_CANVAS, MAX_CANVAS));
  const bg = isObj(r.background) ? r.background : {};
  const ex = isObj(r.export) ? r.export : {};

  let layers: TextLayer[] = Array.isArray(r.layers) ? r.layers.slice(0, 50).map((l) => normalizeLayer(l, "extra")) : [];
  // Top and Bottom chatlogs must always exist, exactly once.
  for (const kind of ["top", "bottom"] as const) {
    const found = layers.filter((l) => l.kind === kind);
    if (found.length === 0) layers = kind === "top" ? [createLayer("top"), ...layers] : [...layers, createLayer("bottom")];
    else if (found.length > 1) layers = layers.filter((l) => l.kind !== kind || l === found[0]);
  }
  const seen = new Set<string>();
  layers = layers.map((l) => {
    if (!seen.has(l.id)) {
      seen.add(l.id);
      return l;
    }
    const id = `${l.id}_${seen.size}`;
    seen.add(id);
    return { ...l, id };
  });

  return {
    version: 1,
    name: str(r.name, d.name).slice(0, 80),
    mode: oneOf(r.mode, ["samp", "gtav"] as const, "samp"),
    canvas: {
      width: w,
      height: h,
      fitMode: oneOf(c.fitMode, ["fit", "fill", "original"] as const, "fit"),
      lockAspect: bool(c.lockAspect, true),
      aspectRatio: num(c.aspectRatio, w / h, 0.05, 20),
      bgColor: hex(c.bgColor, d.canvas.bgColor),
      transparent: bool(c.transparent, false),
      imageOffsetX: num(c.imageOffsetX, 0),
      imageOffsetY: num(c.imageOffsetY, 0),
    },
    background: { visible: bool(bg.visible, true), locked: bool(bg.locked, false) },
    layers,
    export: {
      format: oneOf(ex.format, ["png", "jpeg", "webp"] as const, "png"),
      quality: num(ex.quality, 0.92, 0.1, 1),
      fileName: str(ex.fileName, "").slice(0, 120),
    },
    layoutRefHeight: num(r.layoutRefHeight, h, 16, MAX_CANVAS),
  };
}

export interface ProjectFile {
  format: "ssrp-project";
  version: 1;
  project: Project;
  image: { name: string; mime: string; dataUrl: string } | null;
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(blob);
  });
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return await res.blob();
}

export function parseProjectFile(text: string): { project: Project; image: ProjectFile["image"] } {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error("This file is not valid JSON.");
  }
  if (!isObj(json) || json.format !== "ssrp-project") throw new Error("This is not an SSRP Creator by Redmont MC project file.");
  const img = isObj(json.image) && typeof json.image.dataUrl === "string" && json.image.dataUrl.startsWith("data:image/")
    ? {
        name: str(json.image.name, "image"),
        mime: str(json.image.mime, "image/png"),
        dataUrl: json.image.dataUrl as string,
      }
    : null;
  return { project: normalizeProject(json.project), image: img };
}
