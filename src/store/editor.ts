import { create } from "zustand";
import { createLayer, createProject, scaleLayout, uid } from "@/lib/defaults";
import { clamp } from "@/lib/format";
import { validateImageFile } from "@/lib/imageImport";
import {
  BACKGROUND_ID,
  MAX_CANVAS,
  MIN_CANVAS,
  type CanvasConfig,
  type ExportSettings,
  type Mode,
  type Project,
  type TextLayer,
  type TextStyle,
} from "@/lib/types";
import { useUi } from "./ui";

export interface LoadedImage {
  bitmap: ImageBitmap;
  blob: Blob;
  name: string;
  mime: string;
  width: number;
  height: number;
}

const MAX_IMAGE_PIXELS = 190_000_000;
const HISTORY_LIMIT = 100;
const COALESCE_MS = 800;

/** Largest size with the same aspect ratio that fits inside the canvas limits. */
export function fitWithinLimits(w: number, h: number): { w: number; h: number; reduced: boolean } {
  const s = Math.min(1, MAX_CANVAS / w, MAX_CANVAS / h);
  if (s >= 1) return { w: Math.max(MIN_CANVAS, w), h: Math.max(MIN_CANVAS, h), reduced: false };
  return { w: Math.max(MIN_CANVAS, Math.round(w * s)), h: Math.max(MIN_CANVAS, Math.round(h * s)), reduced: true };
}

interface EditorState {
  project: Project;
  image: LoadedImage | null;
  selectedId: string | null;
  past: Project[];
  future: Project[];
  gesture: boolean;
  lastKey: string | null;
  lastTime: number;

  mutate: (fn: (p: Project) => Project, key?: string) => void;
  beginGesture: () => void;
  endGesture: () => void;
  undo: () => void;
  redo: () => void;

  select: (id: string | null) => void;
  setName: (name: string) => void;
  setMode: (mode: Mode) => void;
  updateLayer: (id: string, patch: Partial<TextLayer>, key?: string) => void;
  updateStyle: (id: string, fn: (s: TextStyle) => TextStyle, key?: string) => void;
  applyStyleToAll: (fromId: string) => void;
  addExtraLayer: () => string;
  deleteLayer: (id: string) => void;
  moveLayer: (id: string, dir: 1 | -1) => void;
  toggleVisible: (id: string) => void;
  toggleLocked: (id: string) => void;
  patchCanvas: (patch: Partial<CanvasConfig>, key?: string) => void;
  setCanvasSize: (w: number, h: number) => void;
  patchExport: (patch: Partial<ExportSettings>, key?: string) => void;

  importImage: (file: File | Blob, name?: string) => Promise<{ reducedCanvas: boolean }>;
  removeImage: () => void;
  loadProject: (project: Project, image: LoadedImage | null) => void;
  resetProject: () => void;
  newProject: () => void;
}

export const useEditor = create<EditorState>((set, get) => ({
  project: createProject(),
  image: null,
  selectedId: "top",
  past: [],
  future: [],
  gesture: false,
  lastKey: null,
  lastTime: 0,

  mutate: (fn, key) => {
    const { project, past, gesture, lastKey, lastTime } = get();
    const next = fn(project);
    if (next === project) return;
    const now = Date.now();
    const coalesce = gesture || (key !== undefined && key === lastKey && now - lastTime < COALESCE_MS);
    set({
      project: next,
      past: coalesce ? past : [...past.slice(-(HISTORY_LIMIT - 1)), project],
      future: [],
      lastKey: key ?? null,
      lastTime: now,
    });
  },

  beginGesture: () => {
    const { project, past, gesture } = get();
    if (gesture) return;
    set({ gesture: true, past: [...past.slice(-(HISTORY_LIMIT - 1)), project], future: [], lastKey: null });
  },
  endGesture: () => {
    const { project, past, gesture } = get();
    if (!gesture) return;
    // A drag that changed nothing must not leave an empty undo step behind.
    const unchanged = past.length > 0 && past[past.length - 1] === project;
    set({ gesture: false, past: unchanged ? past.slice(0, -1) : past });
  },

  undo: () => {
    const { past, future, project } = get();
    if (past.length === 0) return;
    const prev = past[past.length - 1];
    set({ project: prev, past: past.slice(0, -1), future: [project, ...future].slice(0, HISTORY_LIMIT), lastKey: null, gesture: false });
    ensureSelectionValid();
  },
  redo: () => {
    const { past, future, project } = get();
    if (future.length === 0) return;
    const [next, ...rest] = future;
    set({ project: next, past: [...past, project].slice(-HISTORY_LIMIT), future: rest, lastKey: null, gesture: false });
    ensureSelectionValid();
  },

  select: (id) => set({ selectedId: id }),
  setName: (name) => get().mutate((p) => ({ ...p, name: name.slice(0, 80) }), "name"),
  setMode: (mode) => get().mutate((p) => (p.mode === mode ? p : { ...p, mode })),

  updateLayer: (id, patch, key) =>
    get().mutate(
      (p) => ({ ...p, layers: p.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)) }),
      key ?? `layer:${id}:${Object.keys(patch).join(",")}`
    ),

  updateStyle: (id, fn, key) =>
    get().mutate(
      (p) => ({
        ...p,
        layers: p.layers.map((l) => (l.id === id ? { ...l, styles: { ...l.styles, [p.mode]: fn(l.styles[p.mode]) } } : l)),
      }),
      key ?? `style:${id}`
    ),

  applyStyleToAll: (fromId) =>
    get().mutate((p) => {
      const src = p.layers.find((l) => l.id === fromId);
      if (!src) return p;
      return {
        ...p,
        layers: p.layers.map((l) => (l.id === fromId ? l : { ...l, styles: { ...l.styles, [p.mode]: { ...src.styles[p.mode] } } })),
      };
    }),

  addExtraLayer: () => {
    const id = uid("t");
    const count = get().project.layers.filter((l) => l.kind === "extra").length;
    const { width, height } = get().project.canvas;
    const base = createLayer("extra", { id, name: `Text ${count + 1}` });
    // New text appears at the centre of the canvas, sized for the current resolution.
    const scaled = scaleLayout({ ...createProject(), layers: [base], layoutRefHeight: 1080, canvas: { ...createProject().canvas, width, height } }, height).layers[0];
    get().mutate((p) => ({ ...p, layers: [...p.layers, scaled] }));
    set({ selectedId: id });
    return id;
  },

  deleteLayer: (id) => {
    const layer = get().project.layers.find((l) => l.id === id);
    if (!layer || layer.kind !== "extra") return;
    get().mutate((p) => ({ ...p, layers: p.layers.filter((l) => l.id !== id) }));
    ensureSelectionValid();
  },

  moveLayer: (id, dir) =>
    get().mutate((p) => {
      const i = p.layers.findIndex((l) => l.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= p.layers.length) return p;
      const layers = p.layers.slice();
      [layers[i], layers[j]] = [layers[j], layers[i]];
      return { ...p, layers };
    }),

  toggleVisible: (id) =>
    get().mutate((p) =>
      id === BACKGROUND_ID
        ? { ...p, background: { ...p.background, visible: !p.background.visible } }
        : { ...p, layers: p.layers.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l)) }
    ),

  toggleLocked: (id) =>
    get().mutate((p) =>
      id === BACKGROUND_ID
        ? { ...p, background: { ...p.background, locked: !p.background.locked } }
        : { ...p, layers: p.layers.map((l) => (l.id === id ? { ...l, locked: !l.locked } : l)) }
    ),

  patchCanvas: (patch, key) => get().mutate((p) => ({ ...p, canvas: { ...p.canvas, ...patch } }), key ?? `canvas:${Object.keys(patch).join(",")}`),

  setCanvasSize: (w, h) => {
    const width = Math.round(clamp(w, MIN_CANVAS, MAX_CANVAS));
    const height = Math.round(clamp(h, MIN_CANVAS, MAX_CANVAS));
    const scale = useUi.getState().scaleOnResize;
    get().mutate((p) => {
      if (p.canvas.width === width && p.canvas.height === height) return p;
      const canvas = {
        ...p.canvas,
        width,
        height,
        aspectRatio:
          p.canvas.lockAspect && Math.abs(width / height - p.canvas.aspectRatio) / p.canvas.aspectRatio < 0.01
            ? p.canvas.aspectRatio
            : width / height,
      };
      const next = { ...p, canvas };
      return scale ? scaleLayout(next, height) : { ...next, layoutRefHeight: height };
    });
    useUi.getState().requestFit();
  },

  patchExport: (patch, key) => get().mutate((p) => ({ ...p, export: { ...p.export, ...patch } }), key ?? `export:${Object.keys(patch).join(",")}`),

  importImage: async (file, name) => {
    const fileLike = file instanceof File ? file : new File([file], name ?? "pasted-image.png", { type: file.type });
    const v = await validateImageFile(fileLike);
    if (!v.ok) throw new Error(v.error);

    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(fileLike);
    } catch {
      throw new Error("The image could not be decoded. It may be corrupt or too large for this browser.");
    }
    if (bitmap.width * bitmap.height > MAX_IMAGE_PIXELS) {
      bitmap.close();
      throw new Error(`The image is too large (${bitmap.width}×${bitmap.height}).`);
    }

    const prev = get().image;
    const loaded: LoadedImage = {
      bitmap,
      blob: fileLike,
      name: fileLike.name || name || "image",
      mime: v.mime ?? fileLike.type,
      width: bitmap.width,
      height: bitmap.height,
    };
    set({ image: loaded });
    prev?.bitmap.close(); // release the previous decoded bitmap: no memory growth when replacing images

    // First image on a default canvas, or a canvas that mirrored the previous image: follow the new image's size.
    const c = get().project.canvas;
    const prevTarget = prev ? fitWithinLimits(prev.width, prev.height) : null;
    const follow = prevTarget ? c.width === prevTarget.w && c.height === prevTarget.h : c.width === 1920 && c.height === 1080;
    const target = fitWithinLimits(loaded.width, loaded.height);
    if (follow) {
      get().patchCanvas({ lockAspect: c.lockAspect, aspectRatio: target.w / target.h });
      get().setCanvasSize(target.w, target.h);
    }
    useUi.getState().requestFit();
    return { reducedCanvas: follow && target.reduced };
  },

  removeImage: () => {
    const prev = get().image;
    set({ image: null });
    prev?.bitmap.close();
  },

  loadProject: (project, image) => {
    const prev = get().image;
    set({ project, image, past: [], future: [], gesture: false, lastKey: null, selectedId: "top" });
    if (prev && prev !== image) prev.bitmap.close();
    useUi.getState().requestFit();
  },

  resetProject: () => {
    const { image, project } = get();
    let fresh = createProject();
    const size = image ? fitWithinLimits(image.width, image.height) : { w: project.canvas.width, h: project.canvas.height };
    fresh = { ...fresh, canvas: { ...fresh.canvas, width: size.w, height: size.h, aspectRatio: size.w / size.h } };
    fresh = scaleLayout(fresh, size.h);
    get().mutate(() => fresh);
    set({ selectedId: "top" });
    useUi.getState().requestFit();
  },

  newProject: () => {
    const prev = get().image;
    set({ project: createProject(), image: null, past: [], future: [], gesture: false, lastKey: null, selectedId: "top" });
    prev?.bitmap.close();
    useUi.getState().requestFit();
  },
}));

function ensureSelectionValid() {
  const { selectedId, project } = useEditor.getState();
  if (selectedId === null || selectedId === BACKGROUND_ID) return;
  if (!project.layers.some((l) => l.id === selectedId)) useEditor.setState({ selectedId: "top" });
}

export function getSelectedLayer(): TextLayer | null {
  const { project, selectedId } = useEditor.getState();
  return project.layers.find((l) => l.id === selectedId) ?? null;
}
