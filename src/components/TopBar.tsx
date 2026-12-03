"use client";

import { Download, FilePlus2, FolderOpen, PanelLeft, PanelRight, Redo2, RotateCcw, Save, Undo2 } from "lucide-react";
import { openProjectFile, resetCurrentProject, runExport, saveProjectFile, startNewProject } from "@/lib/actions";
import { useEditor } from "@/store/editor";
import { useUi } from "@/store/ui";
import { Btn, cx, IconBtn } from "./ui";
import type { Mode } from "@/lib/types";

export function TopBar() {
  const name = useEditor((s) => s.project.name);
  const mode = useEditor((s) => s.project.mode);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const savedAt = useUi((s) => s.savedAt);
  const leftOpen = useUi((s) => s.leftOpen);
  const rightOpen = useUi((s) => s.rightOpen);

  const modes: { id: Mode; label: string; title: string }[] = [
    { id: "samp", label: "GTA SAMP", title: "SA-MP chatlog style" },
    { id: "gtav", label: "GTA V RP", title: "GTA V Roleplay chatlog style (independent typography)" },
  ];

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line bg-panel px-3">
      <IconBtn title="Toggle left panel" className="lg:!hidden" active={leftOpen} onClick={() => useUi.getState().set({ leftOpen: !leftOpen, rightOpen: false })}>
        <PanelLeft size={16} />
      </IconBtn>
      <div className="flex items-center gap-2 pr-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="Redmont MC logo" className="h-9 w-auto shrink-0 object-contain" draggable={false} />
        <span className="hidden whitespace-nowrap text-sm font-bold uppercase tracking-wide text-neutral-100 xl:block">SSRP Creator by Redmont MC</span>
      </div>
      <input
        aria-label="Project name"
        value={name}
        onChange={(e) => useEditor.getState().setName(e.target.value)}
        className="hidden w-28 lg:w-40 rounded-md border border-transparent bg-transparent px-2 py-1 text-xs text-neutral-300 outline-none hover:border-line focus:border-accent sm:block"
      />
      <span className="mx-1 hidden h-5 w-px bg-line sm:block" />
      <IconBtn title="New project" onClick={() => void startNewProject()} data-testid="new-project">
        <FilePlus2 size={16} />
      </IconBtn>
      <IconBtn title="Open project file (Ctrl+O)" onClick={() => void openProjectFile()}>
        <FolderOpen size={16} />
      </IconBtn>
      <IconBtn title="Save project to file (Ctrl+S)" onClick={() => void saveProjectFile()} data-testid="save-project">
        <Save size={16} />
      </IconBtn>
      <IconBtn title="Reset project settings" onClick={() => void resetCurrentProject()}>
        <RotateCcw size={16} />
      </IconBtn>
      <span className="mx-1 h-5 w-px bg-line" />
      <IconBtn title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={() => useEditor.getState().undo()} data-testid="undo">
        <Undo2 size={16} />
      </IconBtn>
      <IconBtn title="Redo (Ctrl+Shift+Z)" disabled={!canRedo} onClick={() => useEditor.getState().redo()} data-testid="redo">
        <Redo2 size={16} />
      </IconBtn>

      <div className="mx-auto flex overflow-hidden rounded-md border border-line bg-panel2" role="group" aria-label="Editor mode">
        {modes.map((m) => (
          <button
            key={m.id}
            title={m.title}
            data-testid={`mode-${m.id}`}
            aria-pressed={mode === m.id}
            onClick={() => useEditor.getState().setMode(m.id)}
            className={cx("whitespace-nowrap px-3 py-1.5 text-xs font-medium transition-colors", mode === m.id ? "bg-primary text-white" : "text-neutral-300 hover:bg-white/10")}
          >
            {m.label}
          </button>
        ))}
      </div>

      <span className="hidden text-[11px] text-muted xl:block" title="Your work is autosaved in this browser (IndexedDB)">
        {savedAt ? `Autosaved ${new Date(savedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : ""}
      </span>
      <Btn variant="primary" icon={<Download size={14} />} onClick={() => void runExport()} title="Export screenshot (Ctrl+E)">
        <span className="hidden sm:inline">Export</span>
      </Btn>
      <IconBtn title="Toggle settings panel" className="lg:!hidden" active={rightOpen} onClick={() => useUi.getState().set({ rightOpen: !rightOpen, leftOpen: false })}>
        <PanelRight size={16} />
      </IconBtn>
    </header>
  );
}
