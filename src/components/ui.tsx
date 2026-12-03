"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { useUi } from "@/store/ui";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function Section({ id, title, icon, children, right }: { id: string; title: string; icon?: ReactNode; children: ReactNode; right?: ReactNode }) {
  const closed = useUi((s) => !!s.closedSections[id]);
  const toggle = useUi((s) => s.toggleSection);
  return (
    <section className="border-b border-line">
      <div className="flex items-center">
        <button
          onClick={() => toggle(id)}
          aria-expanded={!closed}
          className="flex flex-1 items-center gap-2 px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-neutral-300 hover:bg-white/5"
        >
          <ChevronDown size={14} className={cx("shrink-0 text-muted transition-transform", closed && "-rotate-90")} />
          {icon}
          <span>{title}</span>
        </button>
        {right}
      </div>
      {!closed && <div className="space-y-3 px-3 pb-4 pt-1">{children}</div>}
    </section>
  );
}

export function Row({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <div className="flex items-center gap-2" title={hint}>
      <label className="w-[84px] shrink-0 text-xs text-muted">{label}</label>
      <div className="flex min-w-0 flex-1 items-center gap-2">{children}</div>
    </div>
  );
}

export function Note({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warn" }) {
  return (
    <div className={cx("rounded-md border px-2.5 py-2 text-[11px] leading-relaxed", tone === "warn" ? "border-amber-500/30 bg-amber-500/10 text-amber-200" : "border-line bg-white/[0.03] text-muted")}>
      {children}
    </div>
  );
}

export function Btn({
  variant = "default",
  icon,
  children,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "default" | "primary" | "ghost" | "danger"; icon?: ReactNode }) {
  return (
    <button
      {...rest}
      className={cx(
        "inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors disabled:pointer-events-none disabled:opacity-40",
        variant === "default" && "border border-line bg-panel2 text-neutral-200 hover:bg-white/10",
        variant === "primary" && "bg-primary text-white hover:bg-primary-hover active:bg-primary-active",
        variant === "ghost" && "text-neutral-300 hover:bg-white/10",
        variant === "danger" && "border border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20",
        className
      )}
    >
      {icon}
      {children}
    </button>
  );
}

export function IconBtn({
  title,
  active,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { title: string; active?: boolean }) {
  return (
    <button
      {...rest}
      title={title}
      aria-label={title}
      aria-pressed={active}
      className={cx(
        "inline-flex h-7 w-7 items-center justify-center rounded-md text-neutral-300 transition-colors hover:bg-white/10 disabled:pointer-events-none disabled:opacity-30",
        active && "bg-accent/20 text-accent",
        className
      )}
    >
      {children}
    </button>
  );
}

export function Toggle({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: string; hint?: string; disabled?: boolean }) {
  return (
    <label className={cx("flex cursor-pointer select-none items-center gap-2 text-xs text-neutral-200", disabled && "pointer-events-none opacity-40")} title={hint}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cx("relative h-4 w-7 shrink-0 rounded-full transition-colors", checked ? "bg-accent" : "bg-neutral-600")}
      >
        <span className={cx("absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all", checked ? "left-[14px]" : "left-0.5")} />
      </button>
      {label}
    </label>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: ReactNode; title?: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex w-full overflow-hidden rounded-md border border-line bg-panel2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          title={o.title}
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={cx("flex flex-1 items-center justify-center py-1.5 text-xs transition-colors", value === o.value ? "bg-primary text-white" : "text-neutral-300 hover:bg-white/10")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Select({ value, onChange, children, className }: { value: string; onChange: (v: string) => void; children: ReactNode; className?: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={cx("w-full min-w-0 rounded-md border border-line bg-panel2 px-2 py-1.5 text-xs text-neutral-200 outline-none focus:border-accent", className)}>
      {children}
    </select>
  );
}

/**
 * Numeric input that keeps its own draft text, so typing "-" or clearing the field never produces
 * invalid values. `live` commits on every valid keystroke, otherwise on Enter / blur / arrow keys.
 */
export function NumField({
  value,
  onChange,
  min = -1e6,
  max = 1e6,
  step = 1,
  live = true,
  suffix,
  decimals = 0,
  className,
  ariaLabel,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  live?: boolean;
  suffix?: string;
  decimals?: number;
  className?: string;
  ariaLabel?: string;
}) {
  const fmt = (n: number) => String(Number(n.toFixed(decimals)));
  const [draft, setDraft] = useState(fmt(value));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setDraft(fmt(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const parse = (t: string): number | null => {
    const n = Number(t.replace(",", "."));
    return t.trim() !== "" && isFinite(n) ? Math.min(max, Math.max(min, n)) : null;
  };
  const commit = (t: string) => {
    const n = parse(t);
    if (n === null) return setDraft(fmt(value));
    onChange(decimals === 0 ? Math.round(n) : n);
    setDraft(fmt(n));
  };

  return (
    <div className={cx("relative flex min-w-0 flex-1", className)}>
      <input
        aria-label={ariaLabel}
        inputMode="decimal"
        value={draft}
        onFocus={(e) => {
          focused.current = true;
          e.currentTarget.select();
        }}
        onChange={(e) => {
          setDraft(e.target.value);
          if (live) {
            const n = parse(e.target.value);
            if (n !== null) onChange(decimals === 0 ? Math.round(n) : n);
          }
        }}
        onBlur={() => {
          focused.current = false;
          commit(draft);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            const cur = parse(draft) ?? value;
            const d = (e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? step * 10 : step);
            commit(String(cur + d));
          } else if (e.key === "Escape") {
            setDraft(fmt(value));
            (e.target as HTMLInputElement).blur();
          }
        }}
        className="w-full min-w-0 rounded-md border border-line bg-panel2 px-2 py-1.5 text-xs tabular-nums text-neutral-200 outline-none focus:border-accent"
      />
      {suffix && <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-muted">{suffix}</span>}
    </div>
  );
}

export function SliderField({
  value,
  onChange,
  min,
  max,
  step = 1,
  decimals = 0,
  suffix,
  ariaLabel,
}: {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  decimals?: number;
  suffix?: string;
  ariaLabel?: string;
}) {
  return (
    <>
      <input
        type="range"
        aria-label={ariaLabel}
        min={min}
        max={max}
        step={step}
        value={Math.min(max, Math.max(min, value))}
        onChange={(e) => onChange(Number(e.target.value))}
        className="min-w-0 flex-1"
      />
      <NumField value={value} onChange={onChange} min={min} max={max} step={step} decimals={decimals} suffix={suffix} className="!flex-none w-[64px]" ariaLabel={ariaLabel ? `${ariaLabel} value` : undefined} />
    </>
  );
}

const HEX6 = /^#[0-9a-fA-F]{6}$/;

export function ColorField({ value, onChange, ariaLabel }: { value: string; onChange: (v: string) => void; ariaLabel?: string }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <input type="color" aria-label={ariaLabel} value={HEX6.test(value) ? value : "#000000"} onChange={(e) => onChange(e.target.value.toLowerCase())} className="h-7 w-9 shrink-0 cursor-pointer rounded border border-line bg-transparent p-0.5" />
      <input
        value={draft}
        spellCheck={false}
        onChange={(e) => {
          const v = e.target.value.startsWith("#") ? e.target.value : "#" + e.target.value;
          setDraft(v);
          if (HEX6.test(v)) onChange(v.toLowerCase());
        }}
        onBlur={() => setDraft(value)}
        className="w-full min-w-0 rounded-md border border-line bg-panel2 px-2 py-1.5 font-mono text-xs uppercase text-neutral-200 outline-none focus:border-accent"
      />
    </div>
  );
}
