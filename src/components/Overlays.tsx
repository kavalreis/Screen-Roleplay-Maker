"use client";

import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { useEffect } from "react";
import { useUi } from "@/store/ui";
import { Btn, cx } from "./ui";

export function Toasts() {
  const toasts = useUi((s) => s.toasts);
  const dismiss = useUi((s) => s.dismissToast);
  return (
    <div className="pointer-events-none fixed bottom-14 left-1/2 z-50 flex w-[min(92vw,420px)] -translate-x-1/2 flex-col gap-2" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.kind === "error" ? "alert" : "status"}
          data-testid={`toast-${t.kind}`}
          className={cx(
            "pointer-events-auto flex items-start gap-2 rounded-lg border px-3 py-2 text-xs shadow-xl backdrop-blur",
            t.kind === "error" && "border-red-500/40 bg-red-950/90 text-red-100",
            t.kind === "success" && "border-emerald-500/40 bg-emerald-950/90 text-emerald-100",
            t.kind === "info" && "border-line bg-[#26262c]/95 text-neutral-100"
          )}
        >
          {t.kind === "error" ? <AlertCircle size={15} className="mt-px shrink-0" /> : t.kind === "success" ? <CheckCircle2 size={15} className="mt-px shrink-0" /> : <Info size={15} className="mt-px shrink-0" />}
          <span className="flex-1 leading-relaxed">{t.text}</span>
          <button onClick={() => dismiss(t.id)} aria-label="Dismiss" className="text-white/60 hover:text-white">
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}

export function ConfirmDialog() {
  const c = useUi((s) => s.confirm);
  useEffect(() => {
    if (!c) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") c.resolve(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [c]);
  if (!c) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4" onClick={() => c.resolve(false)}>
      <div role="dialog" aria-modal="true" aria-label={c.title} data-testid="confirm" className="w-full max-w-sm rounded-xl border border-line bg-panel p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-sm font-semibold text-neutral-100">{c.title}</h3>
        <p className="mt-2 text-xs leading-relaxed text-muted">{c.message}</p>
        <div className="mt-4 flex justify-end gap-2">
          <Btn onClick={() => c.resolve(false)}>Cancel</Btn>
          <Btn variant={c.danger ? "danger" : "primary"} autoFocus onClick={() => c.resolve(true)} data-testid="confirm-ok">
            {c.confirmLabel}
          </Btn>
        </div>
      </div>
    </div>
  );
}
