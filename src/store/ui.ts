import { create } from "zustand";

export type LeftTab = "image" | "top" | "bottom" | "text" | "layers";
export type Tool = "move" | "hand";

export interface Toast {
  id: number;
  kind: "info" | "success" | "error";
  text: string;
}

export interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  resolve: (ok: boolean) => void;
}

interface UiState {
  zoom: number;
  pan: { x: number; y: number };
  /** While true the canvas re-fits itself whenever the window or canvas size changes. */
  autoFit: boolean;
  fitTick: number;
  tool: Tool;
  spaceHeld: boolean;
  grid: boolean;
  safe: boolean;
  dragOver: boolean;
  cursor: { x: number; y: number } | null;

  leftTab: LeftTab;
  leftOpen: boolean;
  rightOpen: boolean;
  closedSections: Record<string, boolean>;

  scaleOnResize: boolean;
  customFonts: string[];
  fontTick: number;
  savedAt: number | null;
  restoring: boolean;

  toasts: Toast[];
  confirm: ConfirmRequest | null;

  setView: (zoom: number, pan: { x: number; y: number }, manual?: boolean) => void;
  requestFit: () => void;
  set: (patch: Partial<UiState>) => void;
  toggleSection: (id: string) => void;
  notify: (kind: Toast["kind"], text: string) => void;
  dismissToast: (id: number) => void;
  askConfirm: (req: Omit<ConfirmRequest, "resolve">) => Promise<boolean>;
}

let toastId = 1;

export const useUi = create<UiState>((set, get) => ({
  zoom: 1,
  pan: { x: 0, y: 0 },
  autoFit: true,
  fitTick: 0,
  tool: "move",
  spaceHeld: false,
  grid: false,
  safe: false,
  dragOver: false,
  cursor: null,

  leftTab: "image",
  leftOpen: false,
  rightOpen: false,
  closedSections: {},

  scaleOnResize: true,
  customFonts: [],
  fontTick: 0,
  savedAt: null,
  restoring: true,

  toasts: [],
  confirm: null,

  setView: (zoom, pan, manual = true) => set({ zoom, pan, autoFit: manual ? false : get().autoFit }),
  requestFit: () => set({ autoFit: true, fitTick: get().fitTick + 1 }),
  set: (patch) => set(patch),
  toggleSection: (id) => set({ closedSections: { ...get().closedSections, [id]: !get().closedSections[id] } }),

  notify: (kind, text) => {
    const id = toastId++;
    set({ toasts: [...get().toasts.slice(-3), { id, kind, text }] });
    setTimeout(() => get().dismissToast(id), kind === "error" ? 7000 : 3500);
  },
  dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),

  askConfirm: (req) =>
    new Promise<boolean>((resolve) => {
      get().confirm?.resolve(false);
      set({
        confirm: {
          ...req,
          resolve: (ok) => {
            set({ confirm: null });
            resolve(ok);
          },
        },
      });
    }),
}));
