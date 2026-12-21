"use client";

import { RefObject, useEffect, useState } from "react";
import { BarClock } from "@/lib/clock";
import { audioCtx, swung } from "@/lib/audio";
import { Check, Pills, Tip } from "./ui";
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
    <div className="space-y-3">
      <Pills label="strumming pattern" options={PATTERNS.map((x) => ({ value: x.id, label: x.name }))} value={p.id} onPick={setPattern} />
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
      <Tip>{p.tip}{p.hits.includes("x") && " × is a muted scratch."}</Tip>
      <Check checked={!chordsOn} onChange={(on) => setChordsOn(!on)}>I&apos;ll strum: mute the app&apos;s chords</Check>
    </div>
  );
}
