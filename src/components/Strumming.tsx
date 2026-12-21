"use client";

import { RefObject, useEffect, useState } from "react";
import { BarClock } from "./BeatLine";
import { audioCtx, swung } from "@/lib/audio";
import { PATTERNS, patternOf } from "@/lib/groove";

interface Props {
  pattern: string;
  setPattern: (id: string) => void;
  /** Whether the app strums, or leaves it to you. */
  chordsOn: boolean;
  setChordsOn: (on: boolean) => void;
  clock: RefObject<BarClock[]>;
  live: boolean;
}

/** The right hand: a strumming pattern, drawn as the hand moves and lit in time. */
export default function Strumming({ pattern, setPattern, chordsOn, setChordsOn, clock, live }: Props) {
  const p = patternOf(pattern);
  const n = p.hits.length;
  const [slot, setSlot] = useState<number | null>(null);

  useEffect(() => {
    if (!live) return;
    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const now = audioCtx().currentTime;
      const bar = [...clock.current].reverse().find((b) => b.start <= now);
      if (!bar || bar.countIn || bar.silent) return setSlot(null);
      const beats = (now - bar.start) / bar.secPerEighth / 2;
      const x = beats % 1;
      const per = n / 4;
      let k = 0;
      while (k + 1 < per && x >= swung((k + 1) / per, bar.swing ?? 0)) k++;
      setSlot(beats < 4 ? Math.floor(beats) * per + k : null);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [live, clock, n]);

  const counts = n === 16 ? ["", "e", "&", "a"] : ["", "&"];
  return (
    <div id="strum" className="scroll-mt-16 space-y-2 border-t border-neutral-100 pt-4">
      <h3 className="text-center text-base font-bold text-neutral-900">Strumming</h3>
      <div className="flex flex-wrap justify-center gap-1 text-sm">
        {PATTERNS.map((x) => (
          <button key={x.id} onClick={() => setPattern(x.id)} aria-pressed={x.id === p.id}
            className={`rounded-full px-3 py-1 transition-colors ${
              x.id === p.id ? "bg-neutral-800 text-neutral-50" : "text-neutral-500 hover:text-neutral-800"}`}>
            {x.name}
          </button>
        ))}
      </div>
      <ol className="mx-auto grid w-full max-w-xl" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}
        aria-label={`strumming pattern: ${p.name}`}>
        {[...p.hits].map((h, i) => {
          const per = n / 4;
          const accent = h === "D" || h === "U";
          const on = live && slot === i;
          return (
            <li key={i} className={`flex flex-col items-center rounded-lg py-1 ${on ? "bg-amber-200" : ""}`}>
              <span aria-hidden className={`leading-none ${accent ? "text-2xl font-bold text-neutral-900" : "text-lg text-neutral-500"} flex h-7 items-center`}>
                {h === "-" ? <span className="text-neutral-300">·</span> : h === "x" ? "×" : h.toLowerCase() === "d" ? "↓" : "↑"}
              </span>
              <span className={`text-xs tabular-nums ${i % per ? "text-neutral-400" : "font-bold text-neutral-700"}`}>
                {i % per ? counts[i % per] : i / per + 1}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="mx-auto max-w-xl text-center text-sm text-neutral-600">{p.tip}</p>
      <p className="text-center text-xs text-neutral-500">Big arrow: accent. × : muted scratch. Dot: the hand passes without touching.</p>
      <label className="flex items-center justify-center gap-2 text-sm text-neutral-700">
        <input type="checkbox" checked={!chordsOn} onChange={(e) => setChordsOn(!e.target.checked)} className="h-4 w-4 accent-neutral-800" />
        <span><b>I&apos;ll strum:</b> mute the app&apos;s chords and keep the click</span>
      </label>
    </div>
  );
}
