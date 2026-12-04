"use client";

import { ArrowDown, ArrowUp, ClipboardPaste, Eye, EyeOff, Image as ImageIcon, Layers, Lock, Plus, RefreshCw, Trash2, Type, Unlock, Upload, X, Palette } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { pickAndImportImage } from "@/lib/actions";
import { parseColorSegments, processText, stripTimestamp } from "@/lib/chatlog";
import { classifyLine, roleColor } from "@/lib/lineRules";
import { BACKGROUND_ID, type TextLayer } from "@/lib/types";
import { useEditor } from "@/store/editor";
import { useUi, type LeftTab } from "@/store/ui";
import { Btn, cx, IconBtn, Note, NumField, Row, Toggle } from "./ui";

const TABS: { id: LeftTab; label: string; icon: React.ReactNode }[] = [
  { id: "image", label: "Image", icon: <ImageIcon size={17} /> },
  { id: "top", label: "Top", icon: <ArrowUp size={17} /> },
  { id: "bottom", label: "Bottom", icon: <ArrowDown size={17} /> },
  { id: "text", label: "Text", icon: <Type size={17} /> },
  { id: "layers", label: "Layers", icon: <Layers size={17} /> },
];

export function LeftSidebar() {
  const tab = useUi((s) => s.leftTab);
  const open = useUi((s) => s.leftOpen);
  const setTab = (t: LeftTab) => {
    useUi.getState().set({ leftTab: t });
    const ed = useEditor.getState();
    if (t === "top" || t === "bottom") ed.select(t);
    else if (t === "text") {
      const first = ed.project.layers.find((l) => l.kind === "extra");
      if (first) ed.select(first.id);
    } else if (t === "image" && ed.image) ed.select(BACKGROUND_ID);
  };
  return (
    <aside className={cx("z-20 flex h-full shrink-0 border-r border-line bg-panel", open ? "absolute inset-y-0 left-0 shadow-2xl" : "hidden lg:flex")}>
      <nav className="flex w-14 shrink-0 flex-col items-center gap-1 border-r border-line bg-[#17171a] py-2" aria-label="Panels">
        {TABS.map((t) => (
          <button
            key={t.id}
            title={t.label}
            aria-label={t.label}
            aria-pressed={tab === t.id}
            data-testid={`tab-${t.id}`}
            onClick={() => setTab(t.id)}
            className={cx("flex w-11 flex-col items-center gap-0.5 rounded-md py-1.5 text-[10px] transition-colors", tab === t.id ? "bg-accent/20 text-accent" : "text-muted hover:bg-white/5 hover:text-neutral-200")}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </nav>
      <div className="w-[272px] overflow-y-auto xl:w-[300px]">
        {tab === "image" && <ImagePanel />}
        {(tab === "top" || tab === "bottom") && <ChatPanel key={tab} layerId={tab} />}
        {tab === "text" && <ExtraTextPanel />}
        {tab === "layers" && <LayersPanel />}
      </div>
    </aside>
  );
}

function PanelTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between border-b border-line px-3 py-2.5">
      <h2 className="text-[11px] font-semibold uppercase tracking-wider text-neutral-300">{children}</h2>
      {right}
    </div>
  );
}

const fmtBytes = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

function ImagePanel() {
  const image = useEditor((s) => s.image);
  const remove = useEditor((s) => s.removeImage);
  return (
    <div>
      <PanelTitle>Image</PanelTitle>
      <div className="space-y-3 p-3">
        {!image ? (
          <button
            onClick={() => void pickAndImportImage()}
            data-testid="dropzone"
            className="flex w-full flex-col items-center gap-2 rounded-lg border border-dashed border-white/20 px-4 py-8 text-center text-xs text-muted transition-colors hover:border-accent hover:bg-accent/5 hover:text-neutral-200"
          >
            <Upload size={22} className="text-accent" />
            <span className="text-sm font-medium text-neutral-200">Upload screenshot</span>
            <span>Click, drag &amp; drop, or paste (Ctrl+V)</span>
            <span className="text-[10px]">PNG · JPG · WEBP</span>
          </button>
        ) : (
          <>
            <div className="rounded-lg border border-line bg-panel2 p-3 text-xs">
              <p className="truncate font-medium text-neutral-100" title={image.name} data-testid="image-name">
                {image.name}
              </p>
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-muted">
                <dt>Resolution</dt>
                <dd className="text-neutral-300" data-testid="image-dims">
                  {image.width} × {image.height} px
                </dd>
                <dt>Format</dt>
                <dd className="text-neutral-300">{image.mime.replace("image/", "").toUpperCase()}</dd>
                <dt>File size</dt>
                <dd className="text-neutral-300">{fmtBytes(image.blob.size)}</dd>
              </dl>
            </div>
            <div className="flex gap-2">
              <Btn className="flex-1" icon={<RefreshCw size={13} />} onClick={() => void pickAndImportImage()}>
                Replace
              </Btn>
              <Btn className="flex-1" variant="danger" icon={<Trash2 size={13} />} onClick={remove}>
                Remove
              </Btn>
            </div>
            <Note>Replacing keeps all chatlog text, styles and positions. The original file is never recompressed.</Note>
          </>
        )}
        <Note>Everything runs in your browser. Images are not uploaded to any server.</Note>
      </div>
    </div>
  );
}

const PALETTE: [string, string][] = [
  ["FFFFFF", "White"],
  ["FF0000", "Red"],
  ["00FF00", "Green"],
  ["0000FF", "Blue"],
  ["FFFF00", "Yellow"],
  ["FF8000", "Orange"],
  ["C2A2DA", "Purple (/me /do)"],
  ["33CCFF", "Cyan"],
  ["AFAFAF", "Grey"],
  ["FF66CC", "Pink"],
];

function useLayer(id: string): TextLayer | undefined {
  return useEditor((s) => s.project.layers.find((l) => l.id === id));
}

function ChatPanel({ layerId }: { layerId: "top" | "bottom" }) {
  const layer = useLayer(layerId);
  const update = useEditor((s) => s.updateLayer);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const [showPreview, setShowPreview] = useState(true);
  const [showCodes, setShowCodes] = useState(false);
  const mode = useEditor((s) => s.project.mode);
  if (!layer) return null;

  const raw = processText(layer.text, false);
  const removed = raw.filter((l) => stripTimestamp(l) !== l).length;
  const processed = layer.removeTimestamp ? raw.map(stripTimestamp) : raw;

  const insertAtCaret = (code: string) => {
    const ta = taRef.current;
    const start = ta?.selectionStart ?? layer.text.length;
    const end = ta?.selectionEnd ?? start;
    const next = layer.text.slice(0, start) + code + layer.text.slice(end);
    update(layerId, { text: next }, `text:${layerId}`);
    requestAnimationFrame(() => {
      ta?.focus();
      ta?.setSelectionRange(start + code.length, start + code.length);
    });
  };

  return (
    <div data-testid={`panel-${layerId}`}>
      <PanelTitle right={<Toggle checked={layer.visible} onChange={(v) => update(layerId, { visible: v })} label="Enabled" />}>{layer.name}</PanelTitle>
      <div className="space-y-3 p-3">
        <textarea
          ref={taRef}
          data-testid={`text-${layerId}`}
          value={layer.text}
          spellCheck={false}
          onChange={(e) => update(layerId, { text: e.target.value }, `text:${layerId}`)}
          placeholder={"[21:45:32] John_Doe says: Hello!\n* John_Doe waves.  (a leading * = /me colour)\n{FF0000}Red {FFFFFF}white"}
          rows={9}
          className="w-full resize-y rounded-md border border-line bg-[#111114] p-2 font-mono text-xs leading-5 text-neutral-200 outline-none focus:border-accent"
        />
        <div className="flex flex-wrap gap-2">
          <Btn
            icon={<ClipboardPaste size={13} />}
            title="Replace the text with the clipboard contents"
            onClick={async () => {
              try {
                update(layerId, { text: await navigator.clipboard.readText() });
              } catch {
                useUi.getState().notify("info", "Clipboard access was blocked. Click in the box and press Ctrl+V.");
              }
            }}
          >
            Paste
          </Btn>
          <Btn icon={<Palette size={13} />} onClick={() => setShowCodes(!showCodes)} title="Insert a {RRGGBB} colour code at the cursor">
            Color code
          </Btn>
          <Btn variant="ghost" icon={<X size={13} />} onClick={() => update(layerId, { text: "" })} disabled={!layer.text}>
            Clear
          </Btn>
        </div>
        {showCodes && (
          <div className="grid grid-cols-5 gap-1.5 rounded-md border border-line bg-panel2 p-2">
            {PALETTE.map(([hex, name]) => (
              <button key={hex} title={`${name}  {${hex}}`} aria-label={`Insert {${hex}}`} onClick={() => insertAtCaret(`{${hex}}`)} className="h-6 rounded border border-white/20 transition-transform hover:scale-110" style={{ background: `#${hex}` }} />
            ))}
          </div>
        )}

        <div className="space-y-2 rounded-md border border-line bg-white/[0.02] p-2.5">
          <Toggle checked={layer.removeTimestamp} onChange={(v) => update(layerId, { removeTimestamp: v })} label="Auto Remove Timestamp" hint="Strips [HH:MM:SS] from the start of each line. Your original text is kept." />
          <p className="text-[11px] text-muted" data-testid={`ts-count-${layerId}`}>
            {removed > 0 ? `${removed} timestamp${removed > 1 ? "s" : ""} ${layer.removeTimestamp ? "removed from the output" : "detected (toggle on to remove)"}.` : "No timestamps detected."} Original text is never modified.
          </p>
          <button className="text-[11px] text-accent hover:underline" onClick={() => setShowPreview(!showPreview)}>
            {showPreview ? "Hide" : "Show"} result preview
          </button>
          {showPreview && (
            <div data-testid={`preview-${layerId}`} className="max-h-40 overflow-auto rounded bg-black/70 p-2 font-mono text-[11px] leading-[1.35]">
              {processed.length === 0 && <span className="text-muted">(empty)</span>}
              {processed.map((l, i) => (
                <div key={i} className="whitespace-pre-wrap break-words">
                  {(() => {
                    // same pipeline as the canvas: timestamp removal (above) -> /me detection -> colour codes
                    const style = layer.styles[mode];
                    const c = classifyLine(l, { me: layer.meDetect });
                    return parseColorSegments(c.text, c.role ? roleColor(c.role, style) : style.color);
                  })().map((s, j) => (
                    <span key={j} style={{ color: s.color }}>
                      {s.text}
                    </span>
                  ))}
                  {l === "" && " "}
                </div>
              ))}
            </div>
          )}
        </div>

        <Row label="Line spacing" hint="Extra pixels added between lines (canvas pixels)">
          <NumField value={layer.lineSpacing} min={-50} max={200} suffix="px" onChange={(v) => update(layerId, { lineSpacing: v })} />
        </Row>
        <Row label="Wrap width" hint="0 = no wrapping. Long lines wrap at this width (canvas pixels).">
          <NumField value={layer.maxWidth} min={0} max={8192} suffix="px" onChange={(v) => update(layerId, { maxWidth: v })} />
        </Row>
        <p className="text-[11px] leading-relaxed text-muted">
          Colour codes: <code className="rounded bg-white/10 px-1">{"{RRGGBB}"}</code> change colour mid-line; each new line restarts at the default colour, as in the game.
        </p>
      </div>
    </div>
  );
}

function ExtraTextPanel() {
  const allLayers = useEditor((s) => s.project.layers);
  const layers = useMemo(() => allLayers.filter((l) => l.kind === "extra"), [allLayers]);
  const selectedId = useEditor((s) => s.selectedId);
  const add = useEditor((s) => s.addExtraLayer);
  const select = useEditor((s) => s.select);
  const update = useEditor((s) => s.updateLayer);
  const del = useEditor((s) => s.deleteLayer);
  const current = layers.find((l) => l.id === selectedId) ?? layers[0];

  return (
    <div data-testid="panel-text">
      <PanelTitle right={<Btn variant="primary" icon={<Plus size={13} />} onClick={() => add()} data-testid="add-text">Add</Btn>}>Additional Text</PanelTitle>
      <div className="space-y-3 p-3">
        {layers.length === 0 && <Note>Add free-standing text (captions, location, date). It is separate from the Top and Bottom chatlogs.</Note>}
        {layers.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {layers.map((l) => (
              <button key={l.id} onClick={() => select(l.id)} className={cx("rounded-md border px-2 py-1 text-xs", current?.id === l.id ? "border-accent bg-accent/20 text-accent" : "border-line text-neutral-300 hover:bg-white/5")}>
                {l.name}
              </button>
            ))}
          </div>
        )}
        {current && (
          <>
            <Row label="Name">
              <input value={current.name} onChange={(e) => update(current.id, { name: e.target.value.slice(0, 60) }, `name:${current.id}`)} className="w-full rounded-md border border-line bg-panel2 px-2 py-1.5 text-xs outline-none focus:border-accent" />
            </Row>
            <textarea
              data-testid="text-extra"
              value={current.text}
              onChange={(e) => update(current.id, { text: e.target.value }, `text:${current.id}`)}
              rows={5}
              spellCheck={false}
              className="w-full resize-y rounded-md border border-line bg-[#111114] p-2 font-mono text-xs leading-5 text-neutral-200 outline-none focus:border-accent"
            />
            <Toggle checked={current.removeTimestamp} onChange={(v) => update(current.id, { removeTimestamp: v })} label="Auto Remove Timestamp" />
            <Row label="Wrap width">
              <NumField value={current.maxWidth} min={0} max={8192} suffix="px" onChange={(v) => update(current.id, { maxWidth: v })} />
            </Row>
            <Btn variant="danger" icon={<Trash2 size={13} />} onClick={() => del(current.id)}>
              Delete this text
            </Btn>
          </>
        )}
      </div>
    </div>
  );
}

function LayersPanel() {
  const layers = useEditor((s) => s.project.layers);
  const bg = useEditor((s) => s.project.background);
  const image = useEditor((s) => s.image);
  const selectedId = useEditor((s) => s.selectedId);
  const { select, toggleVisible, toggleLocked, moveLayer, deleteLayer, updateLayer } = useEditor.getState();
  const [editing, setEditing] = useState<string | null>(null);

  const ordered = layers.map((l, i) => ({ l, i })).reverse();
  return (
    <div data-testid="panel-layers">
      <PanelTitle>Layers</PanelTitle>
      <ul className="p-2">
        {ordered.map(({ l, i }) => (
          <li key={l.id} data-testid={`layer-${l.id}`} className={cx("group mb-1 flex items-center gap-1 rounded-md border px-1.5 py-1", selectedId === l.id ? "border-accent/60 bg-accent/10" : "border-transparent hover:bg-white/5")}>
            <IconBtn title={l.visible ? "Hide layer" : "Show layer"} onClick={() => toggleVisible(l.id)}>
              {l.visible ? <Eye size={14} /> : <EyeOff size={14} className="text-muted" />}
            </IconBtn>
            <IconBtn title={l.locked ? "Unlock layer" : "Lock layer"} onClick={() => toggleLocked(l.id)}>
              {l.locked ? <Lock size={14} className="text-amber-300" /> : <Unlock size={14} className="text-muted" />}
            </IconBtn>
            {editing === l.id ? (
              <input
                autoFocus
                defaultValue={l.name}
                onBlur={(e) => {
                  updateLayer(l.id, { name: e.target.value.trim() || l.name });
                  setEditing(null);
                }}
                onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                className="min-w-0 flex-1 rounded border border-accent bg-panel2 px-1 text-xs outline-none"
              />
            ) : (
              <button onClick={() => select(l.id)} onDoubleClick={() => setEditing(l.id)} title="Click to select · double-click to rename" className={cx("min-w-0 flex-1 truncate text-left text-xs", l.visible ? "text-neutral-200" : "text-muted")}>
                {l.name}
              </button>
            )}
            <IconBtn title="Move up (in front)" disabled={i === layers.length - 1} onClick={() => moveLayer(l.id, 1)}>
              <ArrowUp size={13} />
            </IconBtn>
            <IconBtn title="Move down (behind)" disabled={i === 0} onClick={() => moveLayer(l.id, -1)}>
              <ArrowDown size={13} />
            </IconBtn>
            {l.kind === "extra" && (
              <IconBtn title="Delete layer" onClick={() => deleteLayer(l.id)}>
                <Trash2 size={13} />
              </IconBtn>
            )}
          </li>
        ))}
        <li data-testid="layer-background" className={cx("mb-1 flex items-center gap-1 rounded-md border px-1.5 py-1", selectedId === BACKGROUND_ID ? "border-accent/60 bg-accent/10" : "border-transparent hover:bg-white/5")}>
          <IconBtn title={bg.visible ? "Hide image" : "Show image"} onClick={() => toggleVisible(BACKGROUND_ID)}>
            {bg.visible ? <Eye size={14} /> : <EyeOff size={14} className="text-muted" />}
          </IconBtn>
          <IconBtn title={bg.locked ? "Unlock image" : "Lock image"} onClick={() => toggleLocked(BACKGROUND_ID)}>
            {bg.locked ? <Lock size={14} className="text-amber-300" /> : <Unlock size={14} className="text-muted" />}
          </IconBtn>
          <button onClick={() => select(BACKGROUND_ID)} className="min-w-0 flex-1 truncate text-left text-xs text-neutral-200">
            Background Image {!image && <span className="text-muted">(empty)</span>}
          </button>
        </li>
      </ul>
      <p className="px-3 pb-3 text-[11px] leading-relaxed text-muted">Top of the list is drawn in front. The background image always stays at the bottom.</p>
    </div>
  );
}
