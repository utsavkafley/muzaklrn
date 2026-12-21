"use client";

import { ReactNode, useEffect, useRef, useState } from "react";

/** A row of choices, one picked. */
export function Pills<T extends string | number>({ label, options, value, onPick }: {
  label: string; options: { value: T; label: string }[]; value: T | null; onPick: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-0.5 text-sm sm:gap-1" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.value)} onClick={() => onPick(o.value)} aria-pressed={value === o.value}
          className={`rounded-full px-2 py-1 transition-colors sm:px-3 ${
            value === o.value ? "bg-neutral-200 text-neutral-900" : "text-neutral-500 hover:text-neutral-900"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A choice that reads as plain text and opens the system's own menu. `display` is what shows when closed. */
export function Pick<T extends string | number>({ label, display, options, value, onPick, big }: {
  label: string; display?: string; options: { value: T; label: string; disabled?: boolean }[]; value: T; onPick: (v: T) => void;
  big?: boolean;
}) {
  return (
    <span className={`relative inline-flex items-center gap-1 rounded-lg focus-within:outline-2 focus-within:outline-offset-4 focus-within:outline-amber-700 ${
      big ? "text-2xl font-bold text-neutral-900" : "text-sm font-semibold text-neutral-600 hover:text-neutral-900"}`}>
      <span aria-hidden>{display ?? options.find((o) => o.value === value)?.label}</span>
      <svg aria-hidden viewBox="0 0 10 6" width={9} className="shrink-0 text-neutral-400">
        <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <select aria-label={label} value={String(value)} className="absolute inset-0 h-full w-full cursor-pointer text-base opacity-0"
        onChange={(e) => {
          const o = options.find((x) => String(x.value) === e.target.value);
          if (o) onPick(o.value);
        }}>
        {options.map((o) => <option key={String(o.value)} value={String(o.value)} disabled={o.disabled}>{o.label}</option>)}
      </select>
    </span>
  );
}

export function Check({ checked, onChange, children }: { checked: boolean; onChange: (on: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-center justify-center gap-2 text-sm text-neutral-700">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-neutral-800" />
      <span>{children}</span>
    </label>
  );
}

export const Tip = ({ children }: { children: ReactNode }) => (
  <p className="mx-auto max-w-2xl text-center text-sm text-neutral-500">{children}</p>
);

/** A button with a small panel above it; a tap elsewhere or Escape closes it. */
export function PopUp({ label, button, children }: { label: string; button: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  return (
    <div ref={box} className="relative">
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label={label} title={label}
        className={`flex h-10 items-center rounded-full px-3 text-sm ${open ? "bg-neutral-200 text-neutral-900" : "text-neutral-600 hover:bg-neutral-100"}`}>
        {button}
      </button>
      {open && (
        <div className="absolute right-0 bottom-full mb-3 w-72 space-y-3 rounded-2xl border border-neutral-200 bg-white p-4 shadow-lg">
          {children}
        </div>
      )}
    </div>
  );
}
