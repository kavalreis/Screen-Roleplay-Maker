import { parseColorSegments, processText, wrapSegments, type Measure } from "./chatlog";
import { classifyLine, roleColor } from "./lineRules";
import type { Rect, Segment, TextLayer, TextStyle } from "./types";

export interface LaidOutLayer {
  lines: Segment[][];
  lineWidths: number[];
  lineHeightPx: number;
  rect: Rect; // canvas pixel space
}

export function lineHeightPx(layer: TextLayer, style: TextStyle): number {
  return Math.max(1, style.fontSize * style.lineHeight + layer.lineSpacing);
}

/**
 * Pure layout: converts a layer's text into wrapped, coloured lines and computes its rectangle
 * in CANVAS pixels (never preview pixels). `measure` gives the width of a string for the layer's font.
 */
export function layoutLayer(
  layer: TextLayer,
  style: TextStyle,
  canvasW: number,
  canvasH: number,
  measure: Measure
): LaidOutLayer {
  const rawLines = processText(layer.text, layer.removeTimestamp);
  const lines: Segment[][] = [];
  for (const raw of rawLines) {
    // Pipeline: timestamp removal (above) -> /me detection -> colour codes -> wrap
    const { text, role } = classifyLine(raw, { me: layer.meDetect });
    const segs = parseColorSegments(text, role ? roleColor(role, style) : style.color);
    lines.push(...wrapSegments(segs, layer.maxWidth, measure));
  }
  const lineWidths = lines.map((l) => l.reduce((sum, s) => sum + measure(s.text), 0));
  const lh = lineHeightPx(layer, style);
  const w = lineWidths.length ? Math.max(...lineWidths) : 0;
  const h = lines.length * lh;

  let x: number;
  if (layer.hAlign === "left") x = layer.x;
  else if (layer.hAlign === "right") x = canvasW - layer.x - w;
  else x = canvasW / 2 - w / 2 + layer.x;

  let y: number;
  if (layer.vAlign === "top") y = layer.y;
  else if (layer.vAlign === "bottom") y = canvasH - layer.y - h;
  else y = canvasH / 2 - h / 2 + layer.y;

  return { lines, lineWidths, lineHeightPx: lh, rect: { x, y, w, h } };
}

/** Convert a drag delta in canvas pixels into the change to apply to layer.x / layer.y. */
export function dragDeltaToOffset(layer: Pick<TextLayer, "hAlign" | "vAlign">, dx: number, dy: number) {
  return {
    x: layer.hAlign === "right" ? -dx : dx,
    y: layer.vAlign === "bottom" ? -dy : dy,
  };
}

/** Default anchor offsets for each kind of layer. */
export function defaultPlacement(kind: "top" | "bottom" | "extra", margin: number) {
  if (kind === "bottom") return { x: margin, y: margin, hAlign: "left" as const, vAlign: "bottom" as const };
  if (kind === "top") return { x: margin, y: margin, hAlign: "left" as const, vAlign: "top" as const };
  return { x: 0, y: 0, hAlign: "center" as const, vAlign: "middle" as const };
}
