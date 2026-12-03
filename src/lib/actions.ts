import { useEditor, type LoadedImage } from "@/store/editor";
import { useUi } from "@/store/ui";
import { downloadBlob, exportScreenshot, renderToBlob } from "./export";
import { sanitizeFileName } from "./format";
import { blobToDataUrl, dataUrlToBlob, parseProjectFile, type ProjectFile } from "./projectFile";
import { idbDelete, idbGet, idbSet } from "./storage";
import { normalizeProject } from "./projectFile";
import type { SourceImage } from "./render";

const notify = (kind: "info" | "success" | "error", text: string) => useUi.getState().notify(kind, text);
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function toSource(img: LoadedImage | null): SourceImage | null {
  return img ? { source: img.bitmap, width: img.width, height: img.height } : null;
}

/** Opens the native file dialog and resolves with the picked file (or null if cancelled). */
export function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.style.display = "none";
    input.addEventListener("change", () => {
      resolve(input.files?.[0] ?? null);
      input.remove();
    });
    input.addEventListener("cancel", () => {
      resolve(null);
      input.remove();
    });
    document.body.appendChild(input);
    input.click();
  });
}

export async function importImageFile(file: File | Blob, name?: string) {
  try {
    const { reducedCanvas } = await useEditor.getState().importImage(file, name);
    notify("success", reducedCanvas ? "Image imported. It exceeds the 8192 px canvas limit, so the canvas was reduced proportionally." : "Image imported at its original resolution.");
  } catch (e) {
    notify("error", msg(e));
  }
}

export async function pickAndImportImage() {
  const f = await pickFile("image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp");
  if (f) await importImageFile(f);
}

export async function runExport() {
  const { project, image } = useEditor.getState();
  try {
    const name = await exportScreenshot(project, toSource(image));
    notify("success", `Exported ${name} (${project.canvas.width}×${project.canvas.height}).`);
  } catch (e) {
    notify("error", msg(e));
  }
}

export async function copyToClipboard() {
  const { project, image } = useEditor.getState();
  try {
    if (!navigator.clipboard || typeof ClipboardItem === "undefined") throw new Error("Copying images is not supported in this browser.");
    // Clipboard images are PNG only.
    const png = await renderToBlob({ ...project, export: { ...project.export, format: "png" } }, toSource(image));
    await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
    notify("success", "Screenshot copied to clipboard (PNG).");
  } catch (e) {
    notify("error", msg(e));
  }
}

// ---- Project files --------------------------------------------------------------------------

export async function saveProjectFile() {
  const { project, image } = useEditor.getState();
  try {
    const file: ProjectFile = {
      format: "ssrp-project",
      version: 1,
      project,
      image: image ? { name: image.name, mime: image.mime, dataUrl: await blobToDataUrl(image.blob) } : null,
    };
    const blob = new Blob([JSON.stringify(file)], { type: "application/json" });
    const name = `${sanitizeFileName(project.name, "SSRP_Project")}.ssrp.json`;
    downloadBlob(blob, name);
    notify("success", `Project saved as ${name}.`);
  } catch (e) {
    notify("error", msg(e));
  }
}

async function decodeImage(blob: Blob, name: string): Promise<LoadedImage> {
  const bitmap = await createImageBitmap(blob);
  return { bitmap, blob, name, mime: blob.type, width: bitmap.width, height: bitmap.height };
}

export async function openProjectFile() {
  const f = await pickFile(".json,.ssrp,application/json");
  if (!f) return;
  try {
    if (f.size > 400 * 1024 * 1024) throw new Error("Project file is too large.");
    const { project, image } = parseProjectFile(await f.text());
    let loaded: LoadedImage | null = null;
    if (image) {
      const blob = await dataUrlToBlob(image.dataUrl);
      loaded = await decodeImage(blob, image.name);
    }
    useEditor.getState().loadProject(project, loaded);
    notify("success", `Opened "${project.name}".`);
  } catch (e) {
    notify("error", msg(e));
  }
}

export async function startNewProject() {
  const ok = await useUi.getState().askConfirm({
    title: "Start a new project?",
    message: "The current project, image and unsaved changes will be cleared. Use Save first if you want to keep it.",
    confirmLabel: "New project",
    danger: true,
  });
  if (!ok) return;
  useEditor.getState().newProject();
  await clearAutosave();
  notify("info", "New project created.");
}

export async function resetCurrentProject() {
  const ok = await useUi.getState().askConfirm({
    title: "Reset project settings?",
    message: "Chatlog text, styles, positions and layers return to their defaults. The imported image is kept. You can undo this.",
    confirmLabel: "Reset",
    danger: true,
  });
  if (!ok) return;
  useEditor.getState().resetProject();
  notify("info", "Project reset.");
}

// ---- Autosave (IndexedDB) ---------------------------------------------------------------------

const AUTOSAVE_PROJECT = "autosave-project";
const AUTOSAVE_IMAGE = "autosave-image";

interface StoredImage {
  blob: Blob;
  name: string;
  mime: string;
}

export async function saveAutosave(project: unknown, image: LoadedImage | null, imageChanged: boolean) {
  await idbSet(AUTOSAVE_PROJECT, { project, savedAt: Date.now() });
  if (imageChanged) {
    if (image) await idbSet(AUTOSAVE_IMAGE, { blob: image.blob, name: image.name, mime: image.mime } satisfies StoredImage);
    else await idbDelete(AUTOSAVE_IMAGE);
  }
}

export async function clearAutosave() {
  try {
    await idbDelete(AUTOSAVE_PROJECT);
    await idbDelete(AUTOSAVE_IMAGE);
  } catch {
    /* ignore */
  }
}

export async function restoreAutosave(): Promise<boolean> {
  try {
    const stored = await idbGet<{ project: unknown }>(AUTOSAVE_PROJECT);
    if (!stored) return false;
    const project = normalizeProject(stored.project);
    let loaded: LoadedImage | null = null;
    const img = await idbGet<StoredImage>(AUTOSAVE_IMAGE);
    if (img?.blob) {
      try {
        loaded = await decodeImage(img.blob, img.name);
      } catch {
        loaded = null;
      }
    }
    useEditor.getState().loadProject(project, loaded);
    return true;
  } catch {
    return false;
  }
}
