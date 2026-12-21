"use client";

import { PlayOptions, PlaySel } from "./steps";
import { PracticeCtx } from "./types";

interface Props {
  ctx: PracticeCtx;
  sel: PlaySel;
  setSel: (sel: PlaySel) => void;
}

/** Playing over the progression: on your own, or with something from the app to copy. */
export default function Practice({ ctx, sel, setSel }: Props) {
  return (
    <section id="play" aria-labelledby="play-h" className="scroll-mt-16 space-y-3 rounded-2xl border border-neutral-200 bg-white p-3 sm:p-4">
      <div className="text-center">
        <h2 id="play-h" className="text-lg font-bold text-neutral-900">Play over it</h2>
        <p className="text-xs text-neutral-500">What the app plays over your chords. It shows on the neck above.</p>
      </div>
      <PlayOptions ctx={ctx} sel={sel} setSel={setSel} />
    </section>
  );
}
