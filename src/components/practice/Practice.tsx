"use client";

import { STEPS } from "./steps";
import { PracticeCtx } from "./types";

interface Props {
  ctx: PracticeCtx;
  sel: unknown;
  setSel: (sel: unknown) => void;
}

/** Chord tones over the progression, in the position on the neck. */
export default function Practice({ ctx, sel, setSel }: Props) {
  const step = STEPS[0];
  const Options = step.Options;
  return (
    <section aria-labelledby="tones-h" className="space-y-3 rounded-2xl border border-neutral-200 bg-white p-3 sm:p-4">
      <h2 id="tones-h" className="text-center text-lg font-bold text-neutral-900">Chord tones</h2>
      <Options ctx={ctx} sel={sel ?? step.initial} setSel={setSel} />
      <p className="text-center text-xs leading-relaxed text-neutral-500">{step.how}</p>
    </section>
  );
}
