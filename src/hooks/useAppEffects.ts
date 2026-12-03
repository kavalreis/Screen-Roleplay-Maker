"use client";

import { useEffect } from "react";
import { importImageFile, openProjectFile, restoreAutosave, runExport, saveAutosave, saveProjectFile } from "@/lib/actions";
import { restoreCustomFonts } from "@/lib/fonts";
import { BACKGROUND_ID } from "@/lib/types";
import { useEditor } from "@/store/editor";
import { useUi } from "@/store/ui";

const isTyping = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
};

/** Session restore + debounced autosave to IndexedDB + custom fonts + font load tracking. */
function useSession() {
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const fonts = await restoreCustomFonts();
      if (fonts.length) useUi.getState().set({ customFonts: fonts });
      const restored = await restoreAutosave();
      if (cancelled) return;
      useUi.getState().set({ restoring: false });
      if (restored) useUi.getState().notify("info", "Restored your last session.");
    })();

    const onFont = () => useUi.getState().set({ fontTick: useUi.getState().fontTick + 1 });
    document.fonts?.addEventListener?.("loadingdone", onFont);

    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastImage = useEditor.getState().image;
    let imageChanged = false;
    let dirty = false;
    const unsub = useEditor.subscribe((s, prev) => {
      if (useUi.getState().restoring) return;
      if (s.image !== prev.image) imageChanged = true;
      if (s.project === prev.project && s.image === prev.image) return;
      dirty = true;
      lastImage = s.image;
      clearTimeout(timer);
      timer = setTimeout(async () => {
        if (!dirty) return;
        dirty = false;
        const { project, image } = useEditor.getState();
        const changed = imageChanged || image !== lastImage;
        imageChanged = false;
        try {
          await saveAutosave(project, image, changed);
          useUi.getState().set({ savedAt: Date.now() });
        } catch {
          /* private mode / quota: autosave is best effort */
        }
      }, 700);
    });
    return () => {
      cancelled = true;
      unsub();
      clearTimeout(timer);
      document.fonts?.removeEventListener?.("loadingdone", onFont);
    };
  }, []);
}

/** Paste (Ctrl+V) and drag & drop of images anywhere in the window. */
function usePasteDrop() {
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = Array.from(e.clipboardData?.items ?? []);
      const img = items.find((i) => i.kind === "file" && i.type.startsWith("image/"));
      if (!img) return; // plain text paste keeps working in text fields
      const file = img.getAsFile();
      if (!file) return;
      e.preventDefault();
      void importImageFile(file, "pasted-image.png");
    };

    let depth = 0;
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");
    const onEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth++;
      useUi.getState().set({ dragOver: true });
    };
    const onOver = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault(); // required so that "drop" fires
    };
    const onLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) useUi.getState().set({ dragOver: false });
    };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      useUi.getState().set({ dragOver: false });
      const files = Array.from(e.dataTransfer?.files ?? []);
      if (files.length === 0) return;
      const image = files.find((f) => /^image\//.test(f.type) || /\.(png|jpe?g|webp)$/i.test(f.name));
      // Non-images are rejected by the validator with a clear message.
      void importImageFile(image ?? files[0]);
    };

    window.addEventListener("paste", onPaste);
    window.addEventListener("dragenter", onEnter);
    window.addEventListener("dragover", onOver);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("paste", onPaste);
      window.removeEventListener("dragenter", onEnter);
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, []);
}

function useShortcuts() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const ed = useEditor.getState();
      const ui = useUi.getState();
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === "z") {
        e.preventDefault();
        if (e.shiftKey) ed.redo();
        else ed.undo();
        return;
      }
      if (mod && key === "y") {
        e.preventDefault();
        ed.redo();
        return;
      }
      if (mod && key === "s") {
        e.preventDefault();
        void saveProjectFile();
        return;
      }
      if (mod && key === "e") {
        e.preventDefault();
        void runExport();
        return;
      }
      if (mod && key === "o") {
        e.preventDefault();
        void openProjectFile();
        return;
      }

      if (isTyping(e.target) || mod || e.altKey) return;

      if (e.code === "Space") {
        e.preventDefault();
        if (!ui.spaceHeld) ui.set({ spaceHeld: true });
        return;
      }
      if (key === "+" || key === "=") {
        e.preventDefault();
        zoomBy(1.25);
      } else if (key === "-") {
        e.preventDefault();
        zoomBy(0.8);
      } else if (key === "0") {
        ui.requestFit();
      } else if (key === "1") {
        zoomTo(1);
      } else if (key === "h") {
        ui.set({ tool: ui.tool === "hand" ? "move" : "hand" });
      } else if (key === "v") {
        ui.set({ tool: "move" });
      } else if ((key === "delete" || key === "backspace") && ed.selectedId && ed.selectedId !== BACKGROUND_ID) {
        const l = ed.project.layers.find((x) => x.id === ed.selectedId);
        if (l && l.kind === "extra" && !l.locked) {
          e.preventDefault();
          ed.deleteLayer(l.id);
        }
      } else if (key.startsWith("arrow") && ed.selectedId && ed.selectedId !== BACKGROUND_ID) {
        const l = ed.project.layers.find((x) => x.id === ed.selectedId);
        if (!l || l.locked) return;
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = key === "arrowright" ? step : key === "arrowleft" ? -step : 0;
        const dy = key === "arrowdown" ? step : key === "arrowup" ? -step : 0;
        ed.updateLayer(
          l.id,
          { x: l.x + (l.hAlign === "right" ? -dx : dx), y: l.y + (l.vAlign === "bottom" ? -dy : dy) },
          `nudge:${l.id}`
        );
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") useUi.getState().set({ spaceHeld: false });
    };
    const onBlur = () => useUi.getState().set({ spaceHeld: false });
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);
}

// Zoom helpers that work from the keyboard (viewport size is published by CanvasViewport).
export const viewportSize = { w: 0, h: 0 };
const ZMIN = 0.02;
const ZMAX = 16;

export function zoomTo(z: number, cx = viewportSize.w / 2, cy = viewportSize.h / 2) {
  const { zoom, pan, setView } = useUi.getState();
  const nz = Math.min(ZMAX, Math.max(ZMIN, z));
  const k = nz / zoom;
  setView(nz, { x: cx - (cx - pan.x) * k, y: cy - (cy - pan.y) * k });
}
export function zoomBy(f: number, cx?: number, cy?: number) {
  zoomTo(useUi.getState().zoom * f, cx, cy);
}

export function useAppEffects() {
  useSession();
  usePasteDrop();
  useShortcuts();
}
