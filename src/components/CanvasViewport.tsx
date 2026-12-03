"use client";

import { Grid3x3, Hand, Lock, MousePointer2, Maximize, Minus, Plus, ScanLine, Upload, ClipboardPaste } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { pickAndImportImage, toSource } from "@/lib/actions";
import { dragDeltaToOffset } from "@/lib/layout";
import { ensureProjectFonts } from "@/lib/fonts";
import { renderScene, type LayerRects } from "@/lib/render";
import { BACKGROUND_ID } from "@/lib/types";
import { useEditor } from "@/store/editor";
import { useUi } from "@/store/ui";
import { viewportSize, zoomBy, zoomTo } from "@/hooks/useAppEffects";
import { Btn, cx, IconBtn } from "./ui";

type Drag =
  | { type: "pan"; sx: number; sy: number; px: number; py: number }
  | { type: "layer"; id: string; sx: number; sy: number; ox: number; oy: number; moved: boolean };

export function CanvasViewport() {
  const project = useEditor((s) => s.project);
  const image = useEditor((s) => s.image);
  const selectedId = useEditor((s) => s.selectedId);
  const zoom = useUi((s) => s.zoom);
  const pan = useUi((s) => s.pan);
  const tool = useUi((s) => s.tool);
  const spaceHeld = useUi((s) => s.spaceHeld);
  const grid = useUi((s) => s.grid);
  const safe = useUi((s) => s.safe);
  const dragOver = useUi((s) => s.dragOver);
  const fontTick = useUi((s) => s.fontTick);
  const cursor = useUi((s) => s.cursor);
  const fitTick = useUi((s) => s.fitTick);

  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const [rects, setRects] = useState<LayerRects>(new Map());
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [localFontTick, setLocalFontTick] = useState(0);

  const { width: W, height: H } = project.canvas;

  // ---- Make sure fonts are loaded before painting (canvas does not wait for web fonts) ----
  const fontSig = project.layers.map((l) => `${l.styles.samp.fontFamily}|${l.styles.samp.bold}|${l.styles.gtav.fontFamily}|${l.styles.gtav.bold}`).join(";");
  useEffect(() => {
    let alive = true;
    ensureProjectFonts(project).then(() => alive && setLocalFontTick((t) => t + 1));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fontSig]);

  // ---- Render (shared renderer: identical to export) -------------------------------------------
  const raf = useRef(0);
  useEffect(() => {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      if (canvas.width !== W) canvas.width = W;
      if (canvas.height !== H) canvas.height = H;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      setRects(renderScene(ctx, project, toSource(image)));
    });
    return () => cancelAnimationFrame(raf.current);
  }, [project, image, W, H, fontTick, localFontTick]);

  // ---- Fit / viewport size ----------------------------------------------------------------------
  const fit = useCallback(() => {
    const el = wrapRef.current;
    if (!el) return;
    const cw = el.clientWidth;
    const ch = el.clientHeight;
    const { width, height } = useEditor.getState().project.canvas;
    const z = Math.min(16, Math.max(0.02, Math.min((cw - 56) / width, (ch - 72) / height)));
    useUi.getState().setView(z, { x: (cw - width * z) / 2, y: (ch - height * z) / 2 - 8 }, false);
  }, []);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      viewportSize.w = el.clientWidth;
      viewportSize.h = el.clientHeight;
      if (useUi.getState().autoFit) fit();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fit]);

  useEffect(() => {
    fit();
  }, [fitTick, fit]);

  // ---- Wheel: ctrl/cmd = zoom at cursor, plain = pan ------------------------------------------
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) {
        zoomBy(Math.exp(-e.deltaY * 0.0018), e.clientX - r.left, e.clientY - r.top);
      } else {
        const { zoom: z, pan: p, setView } = useUi.getState();
        setView(z, e.shiftKey ? { x: p.x - e.deltaY, y: p.y } : { x: p.x - e.deltaX, y: p.y - e.deltaY });
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // ---- Pointer interaction ---------------------------------------------------------------------
  const toCanvas = (clientX: number, clientY: number) => {
    const r = wrapRef.current!.getBoundingClientRect();
    const { pan: p, zoom: z } = useUi.getState();
    return { x: (clientX - r.left - p.x) / z, y: (clientY - r.top - p.y) / z };
  };

  const hitTest = (cx_: number, cy_: number): string | null => {
    const { project: pr } = useEditor.getState();
    const tol = 4 / useUi.getState().zoom;
    for (let i = pr.layers.length - 1; i >= 0; i--) {
      const l = pr.layers[i];
      if (!l.visible) continue;
      const r = rects.get(l.id);
      if (!r || r.w === 0 || r.h === 0) continue;
      if (cx_ >= r.x - tol && cx_ <= r.x + r.w + tol && cy_ >= r.y - tol && cy_ <= r.y + r.h + tol) return l.id;
    }
    return null;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const ui = useUi.getState();
    const ed = useEditor.getState();
    const panning = e.button === 1 || ui.tool === "hand" || ui.spaceHeld;
    if (e.button !== 0 && e.button !== 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);

    if (panning) {
      e.preventDefault();
      dragRef.current = { type: "pan", sx: e.clientX, sy: e.clientY, px: ui.pan.x, py: ui.pan.y };
      return;
    }
    const p = toCanvas(e.clientX, e.clientY);
    const id = hitTest(p.x, p.y);
    if (id) {
      ed.select(id);
      const layer = ed.project.layers.find((l) => l.id === id)!;
      if (!layer.locked) dragRef.current = { type: "layer", id, sx: e.clientX, sy: e.clientY, ox: layer.x, oy: layer.y, moved: false };
    } else {
      const inside = p.x >= 0 && p.y >= 0 && p.x <= W && p.y <= H;
      ed.select(inside && ed.image ? BACKGROUND_ID : null);
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    const ui = useUi.getState();
    if (!d) {
      const p = toCanvas(e.clientX, e.clientY);
      ui.set({ cursor: { x: Math.round(p.x), y: Math.round(p.y) } });
      if (!(ui.tool === "hand" || ui.spaceHeld)) {
        const h = hitTest(p.x, p.y);
        if (h !== hoverId) setHoverId(h);
      }
      return;
    }
    if (d.type === "pan") {
      ui.setView(ui.zoom, { x: d.px + (e.clientX - d.sx), y: d.py + (e.clientY - d.sy) });
      return;
    }
    const layer = useEditor.getState().project.layers.find((l) => l.id === d.id);
    if (!layer) return;
    let dx = (e.clientX - d.sx) / ui.zoom;
    let dy = (e.clientY - d.sy) / ui.zoom;
    if (!d.moved) {
      if (Math.hypot(dx, dy) * ui.zoom < 3) return; // ignore click jitter
      d.moved = true;
      useEditor.getState().beginGesture();
    }
    if (e.shiftKey) {
      if (Math.abs(dx) > Math.abs(dy)) dy = 0;
      else dx = 0;
    }
    const off = dragDeltaToOffset(layer, dx, dy);
    useEditor.getState().updateLayer(d.id, { x: Math.round(d.ox + off.x), y: Math.round(d.oy + off.y) });
  };

  const endDrag = (e: React.PointerEvent) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (d?.type === "layer" && d.moved) useEditor.getState().endGesture();
  };

  // ---- Overlay geometry ------------------------------------------------------------------------
  const selRect = selectedId && selectedId !== BACKGROUND_ID ? rects.get(selectedId) : undefined;
  const selLayer = project.layers.find((l) => l.id === selectedId);
  const hoverRect = hoverId && hoverId !== selectedId ? rects.get(hoverId) : undefined;
  const panning = tool === "hand" || spaceHeld;
  const gridStep = Math.max(10, Math.round(H / 20 / 10) * 10);

  const rectStyle = (r: { x: number; y: number; w: number; h: number }) => ({
    left: r.x * zoom,
    top: r.y * zoom,
    width: Math.max(2, r.w * zoom),
    height: Math.max(2, r.h * zoom),
  });

  return (
    <div className="relative flex min-w-0 flex-1 flex-col bg-[#0f0f11]">
      <div
        ref={wrapRef}
        data-testid="viewport"
        className={cx("relative flex-1 touch-none select-none overflow-hidden", panning ? (dragRef.current ? "cursor-grabbing" : "cursor-grab") : hoverId ? "cursor-move" : "cursor-default")}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={() => {
          setHoverId(null);
          useUi.getState().set({ cursor: null });
        }}
      >
        {/* Stage: the canvas shows exactly what export will produce. Everything else is overlay only. */}
        <div className="absolute" style={{ left: pan.x, top: pan.y, width: W * zoom, height: H * zoom }}>
          <div className="absolute inset-0 shadow-[0_0_0_1px_rgba(255,255,255,0.12),0_12px_48px_rgba(0,0,0,0.6)]" style={project.canvas.transparent ? { backgroundImage: "repeating-conic-gradient(#2a2a30 0% 25%, #1d1d22 0% 50%)", backgroundSize: "16px 16px" } : undefined} />
          <canvas
            ref={canvasRef}
            data-testid="preview-canvas"
            width={W}
            height={H}
            className="absolute inset-0 block"
            style={{ width: W * zoom, height: H * zoom, imageRendering: zoom >= 2 ? "pixelated" : "auto" }}
          />

          {grid && <div className="pointer-events-none absolute inset-0" style={{ backgroundImage: "linear-gradient(to right, rgba(255,255,255,0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.14) 1px, transparent 1px)", backgroundSize: `${gridStep * zoom}px ${gridStep * zoom}px` }} />}

          {safe && (
            <>
              <div className="pointer-events-none absolute border border-dashed border-emerald-400/70" style={{ inset: "3.5%" }} title="Action safe 93%" />
              <div className="pointer-events-none absolute border border-dashed border-amber-400/70" style={{ inset: "5%" }} title="Title safe 90%" />
              <span className="pointer-events-none absolute text-[10px] text-emerald-300/80" style={{ left: "3.5%", top: "3.5%", transform: "translateY(-120%)" }}>action safe</span>
              <span className="pointer-events-none absolute text-[10px] text-amber-300/80" style={{ left: "5%", top: "5%", transform: "translateY(120%)" }}>title safe</span>
            </>
          )}

          {hoverRect && hoverRect.w > 0 && <div className="pointer-events-none absolute border border-dashed border-accent/70" style={rectStyle(hoverRect)} />}
          {selRect && selRect.w > 0 && (
            <div data-testid="selection-box" className="pointer-events-none absolute border-[1.5px] border-accent" style={rectStyle(selRect)}>
              {selLayer?.locked && (
                <span className="absolute -top-5 left-0 flex items-center gap-1 rounded bg-accent px-1.5 py-0.5 text-[10px] text-white">
                  <Lock size={10} /> Locked
                </span>
              )}
              {!selLayer?.locked && selLayer && <span className="absolute -top-5 left-0 whitespace-nowrap rounded bg-accent px-1.5 py-0.5 text-[10px] text-white">{selLayer.name}</span>}
            </div>
          )}
        </div>

        {/* Empty state (not part of the canvas / export) */}
        {!image && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center" onPointerDown={(e) => e.stopPropagation()}>
            <div className="pointer-events-auto max-w-sm rounded-xl border border-dashed border-white/20 bg-black/60 p-6 text-center backdrop-blur">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.png" alt="Redmont MC logo" className="mx-auto mb-3 h-20 w-auto object-contain" draggable={false} />
              <Upload className="mx-auto mb-2 text-accent" size={24} />
              <p className="text-sm font-medium text-neutral-100">Drop a GTA screenshot here</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                PNG, JPG or WEBP · drag &amp; drop, click to browse, or paste with <kbd className="rounded bg-white/10 px-1">Ctrl</kbd>+<kbd className="rounded bg-white/10 px-1">V</kbd>. Your image never leaves this browser.
              </p>
              <div className="mt-3 flex justify-center gap-2">
                <Btn variant="primary" icon={<Upload size={13} />} onClick={() => void pickAndImportImage()}>
                  Choose image
                </Btn>
                <Btn
                  icon={<ClipboardPaste size={13} />}
                  title="Paste an image from the clipboard"
                  onClick={async () => {
                    try {
                      const items = await navigator.clipboard.read();
                      for (const it of items) {
                        const type = it.types.find((t) => t.startsWith("image/"));
                        if (type) {
                          const { importImageFile } = await import("@/lib/actions");
                          await importImageFile(await it.getType(type), "pasted-image.png");
                          return;
                        }
                      }
                      useUi.getState().notify("info", "No image on the clipboard.");
                    } catch {
                      useUi.getState().notify("info", "Press Ctrl+V to paste an image.");
                    }
                  }}
                >
                  Paste
                </Btn>
              </div>
            </div>
          </div>
        )}

        {dragOver && (
          <div className="pointer-events-none absolute inset-3 flex items-center justify-center rounded-xl border-2 border-dashed border-accent bg-accent/10">
            <span className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-white">Drop image to import</span>
          </div>
        )}
      </div>

      {/* Zoom / navigation controls */}
      <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-t border-line bg-panel px-3 text-xs text-muted">
        <div className="flex items-center gap-1">
          <IconBtn title="Move / select tool (V)" active={tool === "move"} onClick={() => useUi.getState().set({ tool: "move" })}>
            <MousePointer2 size={15} />
          </IconBtn>
          <IconBtn title="Hand tool: pan the canvas (H, or hold Space)" active={tool === "hand"} onClick={() => useUi.getState().set({ tool: tool === "hand" ? "move" : "hand" })}>
            <Hand size={15} />
          </IconBtn>
          <span className="mx-1 h-4 w-px bg-line" />
          <IconBtn title="Toggle grid" active={grid} onClick={() => useUi.getState().set({ grid: !grid })}>
            <Grid3x3 size={15} />
          </IconBtn>
          <IconBtn title="Toggle safe-area guides" active={safe} onClick={() => useUi.getState().set({ safe: !safe })}>
            <ScanLine size={15} />
          </IconBtn>
        </div>
        <div className="hidden font-mono text-[11px] sm:block" data-testid="status">
          {W}×{H}px{cursor ? ` · x ${cursor.x}  y ${cursor.y}` : ""}
        </div>
        <div className="flex items-center gap-1">
          <IconBtn title="Zoom out (-)" onClick={() => zoomBy(0.8)}>
            <Minus size={15} />
          </IconBtn>
          <span className="w-12 text-center font-mono text-[11px] text-neutral-200" data-testid="zoom-label">
            {Math.round(zoom * 100)}%
          </span>
          <IconBtn title="Zoom in (+)" onClick={() => zoomBy(1.25)}>
            <Plus size={15} />
          </IconBtn>
          <Btn variant="ghost" className="!px-2" title="Fit to screen (0)" onClick={() => useUi.getState().requestFit()} icon={<Maximize size={13} />}>
            Fit
          </Btn>
          <Btn variant="ghost" className="!px-2" title="Actual size, 100% (1)" onClick={() => zoomTo(1)}>
            100%
          </Btn>
        </div>
      </div>
    </div>
  );
}
