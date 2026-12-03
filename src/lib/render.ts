import { computePlacement } from "./imageFit";
import { layoutLayer } from "./layout";
import type { Mode, Project, Rect, TextLayer, TextStyle } from "./types";

const GENERIC = new Set(["serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui"]);

export function cssFont(style: TextStyle): string {
  const fam = GENERIC.has(style.fontFamily) ? style.fontFamily : `"${style.fontFamily.replace(/"/g, "")}"`;
  return `${style.bold ? "bold " : ""}${style.fontSize}px ${fam}, sans-serif`;
}

export interface SourceImage {
  source: CanvasImageSource;
  width: number;
  height: number;
}

export type LayerRects = Map<string, Rect>;

function makeMeasure(ctx: CanvasRenderingContext2D, style: TextStyle) {
  ctx.font = cssFont(style);
  const ls = style.letterSpacing;
  return (text: string): number => {
    if (!text) return 0;
    if (ls === 0) return ctx.measureText(text).width;
    // Letter spacing is applied manually (per character) so preview and export agree in every browser.
    let w = 0;
    for (const ch of Array.from(text)) w += ctx.measureText(ch).width + ls;
    return w;
  };
}

function drawString(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, style: TextStyle, mode: "fill" | "stroke") {
  const ls = style.letterSpacing;
  const put = (t: string, px: number) => (mode === "fill" ? ctx.fillText(t, px, y) : ctx.strokeText(t, px, y));
  if (ls === 0) {
    put(text, x);
    return;
  }
  let cx = x;
  for (const ch of Array.from(text)) {
    put(ch, cx);
    cx += ctx.measureText(ch).width + ls;
  }
}

/** Draws one layer with its top-left corner at (ox, oy) in the target context. Full opacity. */
function paintLines(
  ctx: CanvasRenderingContext2D,
  lines: { text: string; color: string }[][],
  lineWidths: number[],
  blockW: number,
  lh: number,
  style: TextStyle,
  layer: TextLayer,
  ox: number,
  oy: number
) {
  ctx.font = cssFont(style);
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  const measure = makeMeasure(ctx, style);

  lines.forEach((segs, i) => {
    let lx = ox;
    if (layer.hAlign === "center") lx += (blockW - lineWidths[i]) / 2;
    else if (layer.hAlign === "right") lx += blockW - lineWidths[i];
    const cy = oy + i * lh + lh / 2;

    // Pass 1: shadow (follows the outline silhouette when an outline is on)
    if (style.shadow.enabled) {
      let sx = lx + style.shadow.offsetX;
      ctx.fillStyle = style.shadow.color;
      ctx.strokeStyle = style.shadow.color;
      ctx.lineWidth = style.outline.enabled ? style.outline.width * 2 : 0;
      for (const seg of segs) {
        if (style.outline.enabled && style.outline.width > 0) drawString(ctx, seg.text, sx, cy + style.shadow.offsetY, style, "stroke");
        drawString(ctx, seg.text, sx, cy + style.shadow.offsetY, style, "fill");
        sx += measure(seg.text);
      }
    }
    // Pass 2: outline
    if (style.outline.enabled && style.outline.width > 0) {
      let ox2 = lx;
      ctx.strokeStyle = style.outline.color;
      ctx.lineWidth = style.outline.width * 2;
      for (const seg of segs) {
        drawString(ctx, seg.text, ox2, cy, style, "stroke");
        ox2 += measure(seg.text);
      }
    }
    // Pass 3: fill with per-segment colours
    let fx = lx;
    for (const seg of segs) {
      ctx.fillStyle = seg.color;
      drawString(ctx, seg.text, fx, cy, style, "fill");
      fx += measure(seg.text);
    }
  });
}

function drawLayer(ctx: CanvasRenderingContext2D, layer: TextLayer, mode: Mode, W: number, H: number): Rect | null {
  const style = layer.styles[mode];
  const measure = makeMeasure(ctx, style);
  const lay = layoutLayer(layer, style, W, H, measure);
  if (lay.lines.length === 0 || lay.rect.w === 0) return lay.rect;

  const { rect } = lay;
  if (style.opacity >= 0.999) {
    ctx.save();
    paintLines(ctx, lay.lines, lay.lineWidths, rect.w, lay.lineHeightPx, style, layer, rect.x, rect.y);
    ctx.restore();
  } else if (style.opacity > 0) {
    // Compose on a scratch canvas first so outline/shadow/fill do not blend into each other.
    const pad = Math.ceil(style.outline.width * 2 + Math.abs(style.shadow.offsetX) + Math.abs(style.shadow.offsetY) + style.fontSize);
    const tmp = document.createElement("canvas");
    tmp.width = Math.ceil(rect.w + pad * 2);
    tmp.height = Math.ceil(rect.h + pad * 2);
    const tctx = tmp.getContext("2d");
    if (tctx) {
      paintLines(tctx, lay.lines, lay.lineWidths, rect.w, lay.lineHeightPx, style, layer, pad, pad);
      ctx.save();
      ctx.globalAlpha = style.opacity;
      ctx.drawImage(tmp, rect.x - pad, rect.y - pad);
      ctx.restore();
    }
  }
  return rect;
}

/**
 * The single rendering routine used by BOTH the live preview and the export, which is what
 * guarantees that they are identical. Returns each text layer's rectangle (canvas pixels).
 */
export function renderScene(
  ctx: CanvasRenderingContext2D,
  project: Project,
  image: SourceImage | null,
  mode: Mode = project.mode
): LayerRects {
  const { width: W, height: H } = project.canvas;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (!project.canvas.transparent) {
    ctx.fillStyle = project.canvas.bgColor;
    ctx.fillRect(0, 0, W, H);
  }

  if (image && project.background.visible) {
    const c = project.canvas;
    const p = computePlacement(image.width, image.height, W, H, c.fitMode, c.imageOffsetX, c.imageOffsetY);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image.source, p.dx, p.dy, p.dw, p.dh);
    ctx.restore();
  }

  const rects: LayerRects = new Map();
  for (const layer of project.layers) {
    if (!layer.visible) continue;
    const r = drawLayer(ctx, layer, mode, W, H);
    if (r) rects.set(layer.id, r);
  }
  return rects;
}

/** Layout rectangles without painting (used when the preview needs hit-boxes only). */
export function measureRects(ctx: CanvasRenderingContext2D, project: Project, mode: Mode = project.mode): LayerRects {
  const rects: LayerRects = new Map();
  for (const layer of project.layers) {
    const style = layer.styles[mode];
    const lay = layoutLayer(layer, style, project.canvas.width, project.canvas.height, makeMeasure(ctx, style));
    rects.set(layer.id, lay.rect);
  }
  return rects;
}
