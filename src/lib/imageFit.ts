import type { FitMode } from "./types";

export interface Placement {
  dx: number;
  dy: number;
  dw: number;
  dh: number;
  scale: number;
}

/**
 * Where the source image is drawn on the canvas. Positions are rounded so that at scale 1
 * the source pixels map 1:1 onto canvas pixels (no resampling).
 */
export function computePlacement(
  imgW: number,
  imgH: number,
  canvasW: number,
  canvasH: number,
  mode: FitMode,
  offsetX = 0,
  offsetY = 0
): Placement {
  let scale = 1;
  if (mode === "fit") scale = Math.min(canvasW / imgW, canvasH / imgH);
  else if (mode === "fill") scale = Math.max(canvasW / imgW, canvasH / imgH);
  const dw = mode === "original" || scale === 1 ? imgW : imgW * scale;
  const dh = mode === "original" || scale === 1 ? imgH : imgH * scale;
  const dx = Math.round((canvasW - dw) / 2 + offsetX);
  const dy = Math.round((canvasH - dh) / 2 + offsetY);
  return { dx, dy, dw, dh, scale };
}

/** Human readable explanation of what the chosen canvas size / fit mode does to the image. */
export function describeFit(
  imgW: number,
  imgH: number,
  canvasW: number,
  canvasH: number,
  mode: FitMode
): { notes: string[]; resampled: boolean } {
  const p = computePlacement(imgW, imgH, canvasW, canvasH, mode);
  const notes: string[] = [];
  const resampled = Math.abs(p.scale - 1) > 1e-9;
  if (!resampled && p.dw === canvasW && p.dh === canvasH) {
    notes.push("Canvas is the same size as the image: pixels are copied 1:1, no scaling.");
    return { notes, resampled };
  }
  if (resampled) {
    const pct = (p.scale * 100).toFixed(1);
    notes.push(
      `Image will be ${p.scale > 1 ? "enlarged" : "reduced"} to ${pct}% (${Math.round(p.dw)}×${Math.round(p.dh)}) because the canvas differs from the image size.`
    );
  } else {
    notes.push("Image is drawn at its original size without scaling.");
  }
  if (p.dw > canvasW + 0.5 || p.dh > canvasH + 0.5) {
    notes.push("Parts of the image fall outside the canvas and will be cropped.");
  }
  if (p.dw < canvasW - 0.5 || p.dh < canvasH - 0.5) {
    notes.push("The canvas is larger than the image, so empty space (background colour) will be visible.");
  }
  return { notes, resampled };
}
