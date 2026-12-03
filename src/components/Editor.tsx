"use client";

import { useAppEffects } from "@/hooks/useAppEffects";
import { CanvasViewport } from "./CanvasViewport";
import { LeftSidebar } from "./LeftPanels";
import { ConfirmDialog, Toasts } from "./Overlays";
import { RightSidebar } from "./RightPanels";
import { TopBar } from "./TopBar";
import { useUi } from "@/store/ui";

export default function Editor() {
  useAppEffects();
  const restoring = useUi((s) => s.restoring);
  const closePanels = () => useUi.getState().set({ leftOpen: false, rightOpen: false });
  const overlayOpen = useUi((s) => s.leftOpen || s.rightOpen);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-bg text-neutral-200" data-ready={!restoring}>
      <TopBar />
      <div className="relative flex min-h-0 flex-1">
        <LeftSidebar />
        <CanvasViewport />
        <RightSidebar />
        {overlayOpen && <button aria-label="Close panels" className="absolute inset-0 z-10 bg-black/40 lg:hidden" onClick={closePanels} />}
      </div>
      <Toasts />
      <ConfirmDialog />
    </div>
  );
}
