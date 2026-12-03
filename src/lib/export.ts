import { defaultFileName, EXT, MIME, sanitizeFileName } from "./format";
import { renderScene, type SourceImage } from "./render";
import { ensureProjectFonts } from "./fonts";
import type { Project } from "./types";

/** Renders the project at its exact canvas resolution on an off-screen canvas (no editor UI). */
export async function renderToBlob(project: Project, image: SourceImage | null): Promise<Blob> {
  await ensureProjectFonts(project);
  const { width, height } = project.canvas;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available in this browser.");

  const { format, quality } = project.export;
  if (format === "jpeg") {
    // JPEG has no alpha channel: paint the background colour underneath.
    ctx.fillStyle = project.canvas.bgColor;
    ctx.fillRect(0, 0, width, height);
  }
  renderScene(ctx, project, image);

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("The browser could not encode the image (canvas too large?)."))),
      MIME[format],
      format === "png" ? undefined : quality
    );
  });
}

export async function exportScreenshot(project: Project, image: SourceImage | null): Promise<string> {
  const blob = await renderToBlob(project, image);
  const base = sanitizeFileName(project.export.fileName, defaultFileName());
  const fileName = `${base}.${EXT[project.export.format]}`;
  downloadBlob(blob, fileName);
  return fileName;
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoke after the browser has started the download.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
