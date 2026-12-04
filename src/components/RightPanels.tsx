"use client";

import { Copy, Download, Image as ImageIcon, Palette, Move, Type, FileUp, FileDown, Save, Trash2, Pencil, Check } from "lucide-react";
import { useEffect, useState } from "react";
import { copyToClipboard, pickFile, runExport } from "@/lib/actions";
import { defaultFileName, EXT } from "@/lib/format";
import { defaultGtavStyle, defaultSampStyle, REF_HEIGHT, RESOLUTION_PRESETS, scaleStyle, uid } from "@/lib/defaults";
import { describeFit } from "@/lib/imageFit";
import { defaultPlacement } from "@/lib/layout";
import { addFontFile, BUILTIN_FONTS } from "@/lib/fonts";
import { downloadBlob } from "@/lib/export";
import {
  BUILTIN_PRESETS,
  exportPresetsJson,
  loadUserPresets,
  parsePresetsJson,
  presetForCanvas,
  saveUserPresets,
  styleToReference,
  type StylePreset,
} from "@/lib/presets";
import { type ExportFormat, type FitMode, type TextLayer } from "@/lib/types";
import { useEditor } from "@/store/editor";
import { useUi } from "@/store/ui";
import { DEFAULT_ME_COLOR } from "@/lib/lineRules";
import { Btn, ColorField, cx, Note, NumField, Row, Section, Segmented, Select, SliderField, Toggle } from "./ui";

export function RightSidebar() {
  const open = useUi((s) => s.rightOpen);
  return (
    <aside className={cx("z-20 h-full w-[296px] shrink-0 overflow-y-auto border-l border-line bg-panel xl:w-[316px]", open ? "absolute inset-y-0 right-0 shadow-2xl" : "hidden lg:block")}>
      <CanvasSection />
      <TypographySection />
      <PositionSection />
      <ColorSection />
      <ExportSection />
    </aside>
  );
}

function useSelectedLayer(): TextLayer | undefined {
  return useEditor((s) => s.project.layers.find((l) => l.id === s.selectedId));
}

function NoLayer() {
  return <Note>Select a text layer (Top Chatlog, Bottom Chatlog or Additional Text) in the canvas, the left panel or the Layers list.</Note>;
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
function ratioLabel(w: number, h: number) {
  const g = gcd(w, h);
  const a = w / g;
  const b = h / g;
  return a <= 64 && b <= 64 ? `${a}:${b}` : (w / h).toFixed(3);
}

// ---------------------------------------------------------------------------------------------
function CanvasSection() {
  const canvas = useEditor((s) => s.project.canvas);
  const image = useEditor((s) => s.image);
  const setSize = useEditor((s) => s.setCanvasSize);
  const patch = useEditor((s) => s.patchCanvas);
  const scaleOnResize = useUi((s) => s.scaleOnResize);

  const presetValue = RESOLUTION_PRESETS.find((p) => p.w === canvas.width && p.h === canvas.height)
    ? `${canvas.width}x${canvas.height}`
    : image && canvas.width === image.width && canvas.height === image.height
      ? "original"
      : "custom";

  const setW = (w: number) => setSize(w, canvas.lockAspect ? Math.round(w / canvas.aspectRatio) : canvas.height);
  const setH = (h: number) => setSize(canvas.lockAspect ? Math.round(h * canvas.aspectRatio) : canvas.width, h);
  const fit = image ? describeFit(image.width, image.height, canvas.width, canvas.height, canvas.fitMode) : null;

  return (
    <Section id="canvas" title="Image & Canvas" icon={<ImageIcon size={13} />}>
      {image && (
        <Row label="Original">
          <span className="text-xs text-neutral-300" data-testid="original-size">
            {image.width} × {image.height} px
          </span>
        </Row>
      )}
      <Row label="Preset">
        <Select
          value={presetValue}
          onChange={(v) => {
            if (v === "original" && image) setSize(image.width, image.height);
            else {
              const p = RESOLUTION_PRESETS.find((x) => `${x.w}x${x.h}` === v);
              if (p) setSize(p.w, p.h);
            }
          }}
        >
          {image && <option value="original">Original image size</option>}
          {RESOLUTION_PRESETS.map((p) => (
            <option key={p.label} value={`${p.w}x${p.h}`}>
              {p.label}
            </option>
          ))}
          {presetValue === "custom" && <option value="custom">Custom resolution</option>}
        </Select>
      </Row>
      <Row label="Width">
        <NumField ariaLabel="Canvas width" value={canvas.width} live={false} min={16} max={8192} suffix="px" onChange={setW} />
      </Row>
      <Row label="Height">
        <NumField ariaLabel="Canvas height" value={canvas.height} live={false} min={16} max={8192} suffix="px" onChange={setH} />
      </Row>
      <Row label="Aspect ratio">
        <span className="text-xs text-neutral-300" data-testid="aspect-label">
          {ratioLabel(canvas.width, canvas.height)}
        </span>
        <span className="ml-auto">
          <Toggle checked={canvas.lockAspect} onChange={(v) => patch({ lockAspect: v, aspectRatio: canvas.width / canvas.height })} label="Lock" hint="Lock aspect ratio while editing width or height" />
        </span>
      </Row>
      <Toggle checked={scaleOnResize} onChange={(v) => useUi.getState().set({ scaleOnResize: v })} label="Scale chatlogs with resolution" hint="Font size, outline and positions are scaled in proportion when the canvas height changes" />

      {image && (
        <>
          <Row label="Image fit">
            <Segmented<FitMode>
              value={canvas.fitMode}
              onChange={(v) => patch({ fitMode: v })}
              options={[
                { value: "fit", label: "Fit", title: "Whole image visible, empty bars if ratios differ" },
                { value: "fill", label: "Fill", title: "Covers the canvas, crops the overflow" },
                { value: "original", label: "Original", title: "Native pixels, centred, no scaling" },
              ]}
            />
          </Row>
          <Row label="Offset X">
            <NumField value={canvas.imageOffsetX} onChange={(v) => patch({ imageOffsetX: v })} suffix="px" />
          </Row>
          <Row label="Offset Y">
            <NumField value={canvas.imageOffsetY} onChange={(v) => patch({ imageOffsetY: v })} suffix="px" />
          </Row>
          {(canvas.imageOffsetX !== 0 || canvas.imageOffsetY !== 0) && (
            <Btn variant="ghost" onClick={() => patch({ imageOffsetX: 0, imageOffsetY: 0 })}>
              Reset image offset
            </Btn>
          )}
          {fit && (
            <Note tone={fit.notes.length > 1 ? "warn" : "info"}>
              <ul className="space-y-1" data-testid="fit-notes">
                {fit.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </Note>
          )}
          {presetValue !== "original" && (
            <Btn onClick={() => setSize(image.width, image.height)} data-testid="match-image">
              Match image size
            </Btn>
          )}
        </>
      )}
      <Row label="Background">
        <ColorField ariaLabel="Canvas background colour" value={canvas.bgColor} onChange={(v) => patch({ bgColor: v })} />
      </Row>
      <Toggle checked={canvas.transparent} onChange={(v) => patch({ transparent: v })} label="Transparent background" hint="Empty areas stay transparent in PNG / WEBP. JPG always uses the background colour." />
    </Section>
  );
}

// ---------------------------------------------------------------------------------------------
function TypographySection() {
  const layer = useSelectedLayer();
  const mode = useEditor((s) => s.project.mode);
  const canvasH = useEditor((s) => s.project.canvas.height);
  const updateStyle = useEditor((s) => s.updateStyle);
  const updateLayer = useEditor((s) => s.updateLayer);
  const applyAll = useEditor((s) => s.applyStyleToAll);
  const customFonts = useUi((s) => s.customFonts);
  const [fontError, setFontError] = useState("");

  if (!layer) {
    return (
      <Section id="typo" title="Typography" icon={<Type size={13} />}>
        <NoLayer />
      </Section>
    );
  }
  const s = layer.styles[mode];
  const set = (fn: (x: typeof s) => typeof s, key: string) => updateStyle(layer.id, fn, `${key}:${layer.id}`);
  const families = [...BUILTIN_FONTS.map((f) => f.family), ...customFonts];
  const known = families.includes(s.fontFamily);

  return (
    <Section id="typo" title="Typography" icon={<Type size={13} />}>
      <Note>
        Editing <b className="text-neutral-200">{layer.name}</b> · <b className="text-neutral-200">{mode === "samp" ? "GTA SAMP" : "GTA V RP"}</b> style. Each mode keeps its own typography.
      </Note>
      <Row label="Font">
        <Select value={s.fontFamily} onChange={(v) => set((x) => ({ ...x, fontFamily: v }), "font")}>
          {BUILTIN_FONTS.map((f) => (
            <option key={f.family} value={f.family}>
              {f.label}
            </option>
          ))}
          {customFonts.length > 0 && (
            <optgroup label="Your fonts">
              {customFonts.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </optgroup>
          )}
          {!known && <option value={s.fontFamily}>{s.fontFamily} (not loaded)</option>}
        </Select>
      </Row>
      <Btn
        icon={<FileUp size={13} />}
        title="Load a .ttf / .otf / .woff2 file from your computer. It is stored only in this browser."
        onClick={async () => {
          const f = await pickFile(".ttf,.otf,.woff,.woff2");
          if (!f) return;
          try {
            const family = await addFontFile(f);
            const ui = useUi.getState();
            ui.set({ customFonts: Array.from(new Set([...ui.customFonts, family])), fontTick: ui.fontTick + 1 });
            updateStyle(layer.id, (x) => ({ ...x, fontFamily: family }));
            setFontError("");
          } catch (e) {
            setFontError(e instanceof Error ? e.message : String(e));
          }
        }}
      >
        Load local font file…
      </Btn>
      {fontError && <Note tone="warn">{fontError}</Note>}
      <Note>Arimo is a bundled, open-licence substitute that is metrically identical to Arial (the typeface SA-MP's chat uses). It is not the original game font file; load your own font file above if you have one.</Note>
      <Row label="Size">
        <NumField ariaLabel="Font size" value={s.fontSize} min={4} max={400} suffix="px" onChange={(v) => set((x) => ({ ...x, fontSize: v }), "size")} />
        <Btn
          variant="ghost"
          className="!px-1.5 whitespace-nowrap"
          title="Reset font size to the default for the current canvas height"
          onClick={() => {
            const d = scaleStyle(mode === "samp" ? defaultSampStyle() : defaultGtavStyle(), canvasH / REF_HEIGHT);
            set((x) => ({ ...x, fontSize: d.fontSize, outline: { ...x.outline, width: x.outline.enabled ? d.outline.width : x.outline.width } }), "size");
          }}
        >
          Auto
        </Btn>
      </Row>
      <Row label="Weight">
        <Segmented value={s.bold ? "bold" : "normal"} onChange={(v) => set((x) => ({ ...x, bold: v === "bold" }), "bold")} options={[{ value: "normal", label: "Regular" }, { value: "bold", label: "Bold" }]} />
      </Row>
      <Row label="Line height">
        <SliderField ariaLabel="Line height" value={s.lineHeight} min={0.8} max={2.5} step={0.01} decimals={2} onChange={(v) => set((x) => ({ ...x, lineHeight: v }), "lh")} suffix="×" />
      </Row>
      <Row label="Letter space">
        <SliderField ariaLabel="Letter spacing" value={s.letterSpacing} min={-5} max={20} step={0.1} decimals={1} onChange={(v) => set((x) => ({ ...x, letterSpacing: v }), "ls")} suffix="px" />
      </Row>
      <div className="space-y-2 rounded-md border border-line bg-white/[0.02] p-2.5" data-testid="me-settings">
        <Toggle checked={layer.meDetect} onChange={(v) => updateLayer(layer.id, { meDetect: v })} label="Enable /me Auto Detection" hint="A line that starts with * is treated as /me and gets the colour below. The * is only a marker and is not drawn. Turn off to show every * as normal text." />
        <Row label="/me color">
          <ColorField ariaLabel="/me text color" value={s.meColor} onChange={(v) => set((x) => ({ ...x, meColor: v }), "mecolor")} />
        </Row>
        <Btn variant="ghost" disabled={s.meColor.toLowerCase() === DEFAULT_ME_COLOR} onClick={() => set((x) => ({ ...x, meColor: DEFAULT_ME_COLOR }), "mecolor")} title="Restore the default /me colour (#C2A2DA)">
          Reset to Default Color
        </Btn>
      </div>
      <Btn onClick={() => applyAll(layer.id)} title="Copy this layer's typography and colours to every other layer in the current mode">
        Apply style to all layers
      </Btn>
      <PresetManager layer={layer} />
    </Section>
  );
}

// ---------------------------------------------------------------------------------------------
function PresetManager({ layer }: { layer: TextLayer }) {
  const mode = useEditor((s) => s.project.mode);
  const canvasH = useEditor((s) => s.project.canvas.height);
  const [user, setUser] = useState<StylePreset[]>([]);
  const [selected, setSelected] = useState("");
  const [form, setForm] = useState<{ kind: "new" | "edit"; name: string; server: string } | null>(null);
  const [msg, setMsg] = useState("");

  useEffect(() => setUser(loadUserPresets()), []);
  const persist = (list: StylePreset[]) => {
    setUser(list);
    saveUserPresets(list);
  };

  const list = [...BUILTIN_PRESETS, ...user].filter((p) => p.mode === mode);
  const current = list.find((p) => p.id === selected);
  const style = layer.styles[mode];

  const apply = (p: StylePreset) => {
    const v = presetForCanvas(p, canvasH);
    useEditor.getState().mutate(
      (pr) => ({
        ...pr,
        layers: pr.layers.map((l) => (l.id === layer.id ? { ...l, lineSpacing: v.lineSpacing, maxWidth: v.maxWidth, styles: { ...l.styles, [pr.mode]: v.style } } : l)),
      })
    );
    setMsg(`Applied "${p.name}".`);
  };

  const snapshot = (id: string, name: string, server: string): StylePreset => ({
    id,
    name: name.trim() || "My preset",
    server: server.trim(),
    mode,
    style: styleToReference(style, canvasH),
    lineSpacing: Math.round((layer.lineSpacing * REF_HEIGHT) / canvasH * 10) / 10,
    maxWidth: layer.maxWidth > 0 ? Math.round((layer.maxWidth * REF_HEIGHT) / canvasH) : 0,
  });

  return (
    <div className="space-y-2 rounded-md border border-line bg-white/[0.02] p-2.5" data-testid="presets">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Style presets · {mode === "samp" ? "SA-MP" : "GTA V RP"}</p>
      <Select value={selected} onChange={(v) => { setSelected(v); setMsg(""); }}>
        <option value="">Choose a preset…</option>
        <optgroup label="Built-in">
          {BUILTIN_PRESETS.filter((p) => p.mode === mode).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </optgroup>
        {user.some((p) => p.mode === mode) && (
          <optgroup label="My presets">
            {user.filter((p) => p.mode === mode).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.server ? ` · ${p.server}` : ""}
              </option>
            ))}
          </optgroup>
        )}
      </Select>
      <div className="flex flex-wrap gap-1.5">
        <Btn variant="primary" disabled={!current} icon={<Check size={13} />} onClick={() => current && apply(current)}>
          Apply
        </Btn>
        <Btn icon={<Save size={13} />} onClick={() => setForm({ kind: "new", name: "", server: "" })} title="Save the current style as a new preset">
          Save as…
        </Btn>
        <Btn disabled={!current || current.builtin} icon={<Pencil size={13} />} onClick={() => current && setForm({ kind: "edit", name: current.name, server: current.server })} title="Rename or change the server label of a custom preset">
          Edit
        </Btn>
        <Btn disabled={!current || current.builtin} variant="danger" icon={<Trash2 size={13} />} onClick={() => { if (current) { persist(user.filter((p) => p.id !== current.id)); setSelected(""); } }}>
          Delete
        </Btn>
      </div>
      {form && (
        <div className="space-y-2 rounded-md border border-line bg-panel2 p-2">
          <input autoFocus placeholder="Preset name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full rounded border border-line bg-[#111114] px-2 py-1.5 text-xs outline-none focus:border-accent" />
          <input placeholder={mode === "gtav" ? "Server / community (optional)" : "Server (optional)"} value={form.server} onChange={(e) => setForm({ ...form, server: e.target.value })} className="w-full rounded border border-line bg-[#111114] px-2 py-1.5 text-xs outline-none focus:border-accent" />
          <div className="flex flex-wrap gap-1.5">
            <Btn
              variant="primary"
              onClick={() => {
                if (form.kind === "new") {
                  const p = snapshot(uid("p"), form.name, form.server);
                  persist([...user, p]);
                  setSelected(p.id);
                } else if (current) {
                  persist(user.map((p) => (p.id === current.id ? { ...p, name: form.name.trim() || p.name, server: form.server.trim() } : p)));
                }
                setForm(null);
              }}
            >
              {form.kind === "new" ? "Save preset" : "Save changes"}
            </Btn>
            {form.kind === "edit" && current && !current.builtin && (
              <Btn
                title="Overwrite this preset with the current typography"
                onClick={() => {
                  persist(user.map((p) => (p.id === current.id ? snapshot(p.id, form.name || p.name, form.server) : p)));
                  setForm(null);
                }}
              >
                Overwrite with current style
              </Btn>
            )}
            <Btn variant="ghost" onClick={() => setForm(null)}>
              Cancel
            </Btn>
          </div>
        </div>
      )}
      <div className="flex gap-1.5">
        <Btn
          icon={<FileDown size={13} />}
          disabled={user.length === 0}
          title="Export all your custom presets as JSON"
          onClick={() => downloadBlob(new Blob([exportPresetsJson(user)], { type: "application/json" }), "ssrp-presets.json")}
        >
          Export
        </Btn>
        <Btn
          icon={<FileUp size={13} />}
          title="Import presets from a JSON file"
          onClick={async () => {
            const f = await pickFile(".json,application/json");
            if (!f) return;
            try {
              const imported = parsePresetsJson(await f.text());
              persist([...user, ...imported]);
              setMsg(`Imported ${imported.length} preset${imported.length > 1 ? "s" : ""}.`);
            } catch (e) {
              setMsg(e instanceof Error ? e.message : String(e));
            }
          }}
        >
          Import
        </Btn>
      </div>
      {msg && <p className="text-[11px] text-muted" role="status">{msg}</p>}
      {mode === "gtav" && <p className="text-[11px] leading-relaxed text-muted">GTA V RP servers use different chat UIs and formats. Tune a style to match yours, then save it as a preset with your server's name.</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
function PositionSection() {
  const layer = useSelectedLayer();
  const canvasH = useEditor((s) => s.project.canvas.height);
  const update = useEditor((s) => s.updateLayer);
  if (!layer) {
    return (
      <Section id="pos" title="Position" icon={<Move size={13} />}>
        <NoLayer />
      </Section>
    );
  }
  const margin = Math.round((10 * canvasH) / REF_HEIGHT);
  const hLabel = layer.hAlign === "left" ? "From left" : layer.hAlign === "right" ? "From right" : "Shift →";
  const vLabel = layer.vAlign === "top" ? "From top" : layer.vAlign === "bottom" ? "From bottom" : "Shift ↓";

  return (
    <Section id="pos" title="Position" icon={<Move size={13} />}>
      <Row label={hLabel} hint="Offset in canvas pixels, measured from the chosen horizontal anchor">
        <NumField ariaLabel="X position" value={layer.x} min={-16384} max={16384} suffix="px" onChange={(v) => update(layer.id, { x: v })} />
      </Row>
      <Row label={vLabel} hint="Offset in canvas pixels, measured from the chosen vertical anchor">
        <NumField ariaLabel="Y position" value={layer.y} min={-16384} max={16384} suffix="px" onChange={(v) => update(layer.id, { y: v })} />
      </Row>
      <Row label="Horizontal">
        <Segmented
          value={layer.hAlign}
          onChange={(v) => update(layer.id, { hAlign: v, x: v === "center" ? 0 : layer.hAlign === "center" ? margin : layer.x })}
          options={[{ value: "left", label: "Left" }, { value: "center", label: "Center" }, { value: "right", label: "Right" }]}
        />
      </Row>
      <Row label="Vertical">
        <Segmented
          value={layer.vAlign}
          onChange={(v) => update(layer.id, { vAlign: v, y: v === "middle" ? 0 : layer.vAlign === "middle" ? margin : layer.y })}
          options={[{ value: "top", label: "Top" }, { value: "middle", label: "Middle" }, { value: "bottom", label: "Bottom" }]}
        />
      </Row>
      <Row label="Layer">
        <Toggle checked={layer.visible} onChange={(v) => update(layer.id, { visible: v })} label="Visible" />
        <Toggle checked={layer.locked} onChange={(v) => update(layer.id, { locked: v })} label="Locked" hint="Locked layers cannot be dragged on the canvas" />
      </Row>
      <Btn
        onClick={() => {
          const d = defaultPlacement(layer.kind, margin);
          update(layer.id, d);
        }}
      >
        Reset position
      </Btn>
      <p className="text-[11px] leading-relaxed text-muted">Drag the layer on the canvas, or use arrow keys (Shift = 10 px). Positions are in canvas pixels, independent of zoom.</p>
    </Section>
  );
}

// ---------------------------------------------------------------------------------------------
function ColorSection() {
  const layer = useSelectedLayer();
  const mode = useEditor((s) => s.project.mode);
  const updateStyle = useEditor((s) => s.updateStyle);
  if (!layer) {
    return (
      <Section id="color" title="Color & Effects" icon={<Palette size={13} />}>
        <NoLayer />
      </Section>
    );
  }
  const s = layer.styles[mode];
  const set = (fn: (x: typeof s) => typeof s, key: string) => updateStyle(layer.id, fn, `${key}:${layer.id}`);
  return (
    <Section id="color" title="Color & Effects" icon={<Palette size={13} />}>
      <Row label="Text color" hint="Default colour. {RRGGBB} codes in the text override it.">
        <ColorField ariaLabel="Text colour" value={s.color} onChange={(v) => set((x) => ({ ...x, color: v }), "color")} />
      </Row>
      <Row label="Opacity">
        <SliderField ariaLabel="Opacity" value={Math.round(s.opacity * 100)} min={0} max={100} suffix="%" onChange={(v) => set((x) => ({ ...x, opacity: v / 100 }), "opacity")} />
      </Row>
      <div className="space-y-2 rounded-md border border-line p-2.5">
        <Toggle checked={s.outline.enabled} onChange={(v) => set((x) => ({ ...x, outline: { ...x.outline, enabled: v } }), "outline")} label="Outline" />
        {s.outline.enabled && (
          <>
            <Row label="Colour">
              <ColorField ariaLabel="Outline colour" value={s.outline.color} onChange={(v) => set((x) => ({ ...x, outline: { ...x.outline, color: v } }), "outline")} />
            </Row>
            <Row label="Width">
              <SliderField ariaLabel="Outline width" value={s.outline.width} min={0} max={12} step={0.5} decimals={1} suffix="px" onChange={(v) => set((x) => ({ ...x, outline: { ...x.outline, width: v } }), "outline")} />
            </Row>
          </>
        )}
      </div>
      <div className="space-y-2 rounded-md border border-line p-2.5">
        <Toggle checked={s.shadow.enabled} onChange={(v) => set((x) => ({ ...x, shadow: { ...x.shadow, enabled: v } }), "shadow")} label="Shadow" />
        {s.shadow.enabled && (
          <>
            <Row label="Colour">
              <ColorField ariaLabel="Shadow colour" value={s.shadow.color} onChange={(v) => set((x) => ({ ...x, shadow: { ...x.shadow, color: v } }), "shadow")} />
            </Row>
            <Row label="Offset X">
              <SliderField ariaLabel="Shadow offset X" value={s.shadow.offsetX} min={-20} max={20} step={0.5} decimals={1} onChange={(v) => set((x) => ({ ...x, shadow: { ...x.shadow, offsetX: v } }), "shadow")} />
            </Row>
            <Row label="Offset Y">
              <SliderField ariaLabel="Shadow offset Y" value={s.shadow.offsetY} min={-20} max={20} step={0.5} decimals={1} onChange={(v) => set((x) => ({ ...x, shadow: { ...x.shadow, offsetY: v } }), "shadow")} />
            </Row>
          </>
        )}
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------------------------------------
function ExportSection() {
  const ex = useEditor((s) => s.project.export);
  const { width, height } = useEditor((s) => s.project.canvas);
  const patch = useEditor((s) => s.patchExport);
  const [placeholder, setPlaceholder] = useState("SSRP_Screenshot_[Date]_[Time]");
  useEffect(() => setPlaceholder(defaultFileName()), []);

  return (
    <Section id="export" title="Export" icon={<Download size={13} />}>
      <Row label="Format">
        <Segmented<ExportFormat>
          value={ex.format}
          onChange={(v) => patch({ format: v })}
          options={[{ value: "png", label: "PNG" }, { value: "jpeg", label: "JPG" }, { value: "webp", label: "WEBP" }]}
        />
      </Row>
      {ex.format !== "png" && (
        <Row label="Quality">
          <SliderField ariaLabel="Export quality" value={Math.round(ex.quality * 100)} min={10} max={100} suffix="%" onChange={(v) => patch({ quality: v / 100 })} />
        </Row>
      )}
      <Row label="File name">
        <input
          data-testid="filename"
          value={ex.fileName}
          placeholder={placeholder}
          onChange={(e) => patch({ fileName: e.target.value.slice(0, 120) }, "fileName")}
          className="w-full min-w-0 rounded-md border border-line bg-panel2 px-2 py-1.5 text-xs outline-none focus:border-accent"
        />
      </Row>
      <p className="text-[11px] text-muted" data-testid="export-summary">
        Output: {width} × {height} px · .{EXT[ex.format]} {ex.format === "png" ? "(lossless)" : ex.format === "jpeg" ? "(no transparency)" : ""}
      </p>
      <div className="flex gap-2">
        <Btn variant="primary" className="flex-1 !py-2" icon={<Download size={14} />} onClick={() => void runExport()} data-testid="export-btn">
          Export Screenshot
        </Btn>
        <Btn icon={<Copy size={14} />} title="Copy the screenshot to the clipboard as PNG" onClick={() => void copyToClipboard()}>
          Copy
        </Btn>
      </div>
    </Section>
  );
}

