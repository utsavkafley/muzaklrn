"use client";

import { DiatonicChord, MOOD_FILL } from "@/lib/harmony";
import { Bar } from "@/lib/progressions";

interface Props {
  bars: Bar[];
  chordOf: (bar: Bar, half: number) => DiatonicChord;
  /** The bar the next chord button fills. */
  target: number | null;
  playing: { bar: number; half: number } | null;
  canAdd: boolean;
  /** Choose a bar: the next chord fills it, and the neck shows it. */
  onPick: (i: number) => void;
  onEmpty: (i: number) => void;
  onAddBar: () => void;
  onRemoveBar: () => void;
  onClear: () => void;
}

/**
 * The progression, four bars to a row. A bar holds one chord, or two that
 * split it (beats 1–2, then 3–4) when a preset has one. Every action is a
 * visible button: pick a bar, empty it, add or remove a bar, clear them all.
 */
export default function ProgressionStrip({ bars, chordOf, target, playing, canAdd, onPick, onEmpty, onAddBar, onRemoveBar, onClear }: Props) {
  return (
    <div className="space-y-2">
      <ol className="grid grid-cols-4 gap-2" aria-label="progression">
        {bars.map((bar, i) => {
          const aimed = target === i;
          const isPlaying = playing?.bar === i;
          return (
            <li key={i} className="relative">
              <button onClick={() => onPick(i)} aria-pressed={aimed}
                aria-label={`bar ${i + 1}: ${bar.length ? bar.map((_, h) => chordOf(bar, h).name).join(" then ") : "empty"}`}
                className={`flex h-16 w-full overflow-hidden rounded-xl border text-left transition ${
                  aimed ? "border-amber-500 ring-2 ring-amber-400" : isPlaying ? "border-neutral-900 ring-2 ring-neutral-900" : "border-neutral-200"
                } ${bar.length ? "" : "border-dashed bg-white hover:border-neutral-400"}`}>
                {bar.length ? bar.map((_, h) => {
                  const c = chordOf(bar, h);
                  const live = isPlaying && playing?.half === h;
                  return (
                    <span key={h} style={{ background: MOOD_FILL[c.mood] }}
                      className={`flex flex-1 flex-col items-center justify-center text-neutral-950 ${h === 1 ? "border-l-2 border-neutral-50" : ""} ${
                        bar.length === 2 && isPlaying && !live ? "opacity-50" : ""}`}>
                      <span className={`${bar.length === 2 ? "text-sm" : "text-lg"} font-bold`}>{c.numeral}</span>
                      <span className="text-xs text-neutral-800">{c.name}</span>
                    </span>
                  );
                }) : (
                  <span className="flex flex-1 flex-col items-center justify-center text-xs text-neutral-400">
                    <span className="font-bold tabular-nums">{i + 1}</span>
                    {aimed ? "next chord goes here" : "empty"}
                  </span>
                )}
              </button>
              {bar.length > 0 && (
                <button onClick={() => onEmpty(i)} aria-label={`empty bar ${i + 1}`}
                  className="absolute -top-2 -right-2 flex h-6 w-6 items-center justify-center rounded-full border border-neutral-200 bg-white text-xs text-neutral-500 shadow-sm hover:text-neutral-900">
                  ✕
                </button>
              )}
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap justify-center gap-2 text-sm">
        <button onClick={onAddBar} disabled={!canAdd}
          className="rounded-full border border-neutral-200 px-3 py-1 text-neutral-600 hover:border-neutral-400 disabled:opacity-30">+ bar</button>
        <button onClick={onRemoveBar} disabled={bars.length <= 1}
          className="rounded-full border border-neutral-200 px-3 py-1 text-neutral-600 hover:border-neutral-400 disabled:opacity-30">− bar</button>
        <button onClick={onClear}
          className="rounded-full border border-neutral-200 px-3 py-1 text-neutral-600 hover:border-neutral-400">clear all</button>
      </div>
    </div>
  );
}
