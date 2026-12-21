"use client";

import { RefObject, useEffect, useRef } from "react";
import BarTab, { TabNow } from "./BarTab";
import { BarClock } from "@/lib/clock";
import { DiatonicChord, MOOD_FILL } from "@/lib/harmony";
import { Bar } from "@/lib/progressions";
import { RiffNote } from "@/lib/riffs";

interface Props {
  bars: Bar[];
  chordOf: (bar: Bar, half: number) => DiatonicChord;
  /** What the app plays over each bar, or null when it plays nothing there or the phrase is written apart. */
  tab: (RiffNote[] | null)[];
  /** The bar the next chord fills, while chords are being picked. */
  target: number | null;
  playing: { bar: number; half: number } | null;
  now: TabNow | null;
  clock: RefObject<BarClock[]>;
  /** Choose a bar: the next chord fills it, and the neck shows it. */
  onPick: (i: number) => void;
  onEmpty: (i: number) => void;
}

/** String names on the bar that starts a row: every second bar on a phone, every fourth on anything wider. */
export const rowStart = (i: number) => (i % 4 === 0 ? "" : i % 2 === 0 ? "sm:hidden" : null);

/**
 * The progression as a sheet: each bar's chord, and under it the line played
 * over that chord as tab. A bar holds one chord, or two that split it.
 */
export default function Sheet({ bars, chordOf, tab, target, playing, now, clock, onPick, onEmpty }: Props) {
  const list = useRef<HTMLOListElement>(null);
  const at = playing?.bar ?? null;
  // A long progression runs under the transport: keep the bar playing in
  // sight, unless you've scrolled away from the neck to change something.
  useEffect(() => {
    const el = at === null ? null : list.current?.children[at];
    if (!el || window.innerWidth < 640) return;
    const neck = document.getElementById("neck")?.getBoundingClientRect();
    if (neck && neck.bottom > 0) el.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [at]);

  const withTab = tab.some(Boolean);
  return (
    <ol ref={list} className={`grid gap-2 ${withTab ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-4"}`} aria-label="progression">
      {bars.map((bar, i) => {
        const aimed = target === i;
        const on = at === i;
        return (
          <li key={i} className={`relative scroll-mb-28 rounded-xl transition-shadow ${bar.length ? "bg-white" : "border border-dashed border-neutral-300"} ${
            on ? "ring-2 ring-neutral-900" : aimed ? "ring-2 ring-amber-400" : ""}`}>
            <button onClick={() => onPick(i)} aria-pressed={aimed}
              aria-label={`bar ${i + 1}: ${bar.length ? bar.map((_, h) => chordOf(bar, h).name).join(" then ") : "empty"}`}
              className="flex h-10 w-full items-center gap-2 px-2.5 text-left">
              {bar.length ? bar.map((_, h) => {
                const c = chordOf(bar, h);
                return (
                  <span key={h} className={`flex min-w-0 flex-1 items-baseline gap-1.5 ${on && bar.length === 2 && playing?.half !== h ? "opacity-40" : ""}`}>
                    <span aria-hidden className="h-2 w-2 shrink-0 self-center rounded-full" style={{ background: MOOD_FILL[c.mood] }} />
                    <span className="truncate font-bold text-neutral-900">{c.name}</span>
                    <span className="hidden text-xs text-neutral-400 sm:inline">{c.numeral}</span>
                  </span>
                );
              }) : <span className="flex-1 text-center text-xs text-neutral-400 tabular-nums">{i + 1}</span>}
            </button>
            {aimed && bar.length > 0 && (
              <button onClick={() => onEmpty(i)} aria-label={`empty bar ${i + 1}`}
                className="absolute -top-2 -right-2 flex h-6 w-6 items-center justify-center rounded-full border border-neutral-200 bg-white text-xs text-neutral-500 shadow-sm hover:text-neutral-900">
                ✕
              </button>
            )}
            {tab[i] && (
              <div className="px-2 pb-1">
                <BarTab notes={tab[i]!} now={on ? now : null} clock={clock} letters={rowStart(i)} />
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
