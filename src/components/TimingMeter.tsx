"use client";

import { DEAD_ON, Timing } from "@/lib/useTiming";

/** Milliseconds either side of the beat the scale shows; past that a tap sits at the end. */
const RANGE = 60;

const TIGHT = "#047857"; // emerald-700
const LOOSE = "#b45309"; // amber-700
const WIDE = "#be123c";  // rose-700

/** How tight a reading is: dead on, a little off, or plainly off. */
const grade = (ms: number) => (ms < DEAD_ON ? TIGHT : ms < 25 ? LOOSE : WIDE);
/** Where a reading sits on the scale, as a percentage across it. */
const at = (ms: number) => `${50 + (Math.max(-RANGE, Math.min(RANGE, ms)) / RANGE) * 50}%`;
const steadiness = (ms: number) => (ms < DEAD_ON ? "rock steady" : ms < 25 ? "steady enough" : "wandering");

/**
 * Tap the beat and see where your hands actually are. Every tap drops onto
 * the scale — early to the left of the beat, late to the right — and the
 * bar is where they sit on average.
 *
 * The ± leads, because it is the honest half. It is the spread of your taps
 * around your own average, and only your hands decide it. Where that
 * average sits is the second line: worth knowing, but a few of those
 * milliseconds belong to the speakers and the keyboard, not to you. Steady
 * and a little ahead is a feel. Dead on and scattered is not.
 */
export default function TimingMeter({ timing, bpm }: { timing: Timing; bpm: number }) {
  const { taps, avg, spread } = timing;
  const last = taps.length ? taps[taps.length - 1] : null;
  // Steady, but a sixth of a beat out, isn't steady playing — it's playing
  // somewhere else, and saying "rock steady" to that would be a lie.
  const adrift = avg !== null && Math.abs(avg) > 60000 / bpm / 6;
  const word = spread === null ? "" : spread >= 25 ? "wandering"
    : adrift ? "steady — but off the beat" : steadiness(spread);
  const tone = spread === null ? TIGHT : spread >= 25 ? WIDE : adrift ? LOOSE : grade(spread);
  // A tap is judged against your own average, not against zero: this one was
  // out of step with your playing, whatever the lag between you and the click.
  const slip = last !== null && avg !== null ? Math.abs(last - avg) : null;
  const lean = avg === null ? null
    : Math.abs(avg) < DEAD_ON ? "right on the click"
    : `sitting ${Math.round(Math.abs(avg))} ms ${avg < 0 ? "ahead of it" : "behind it"}`;

  return (
    <div className="flex items-center gap-2 border-t border-neutral-100 px-3 py-1.5 sm:gap-4 sm:px-5">
      {/* The pad takes a tap from a finger; space takes one from the picking hand. */}
      <button onClick={timing.tap} aria-label="tap the beat"
        style={slip === null ? undefined : { borderColor: grade(slip), color: grade(slip) }}
        className="h-9 shrink-0 rounded-full border-2 border-neutral-300 px-4 text-sm font-bold text-neutral-500 transition-colors active:bg-neutral-100">
        tap
      </button>

      <div aria-hidden className="relative h-7 w-16 shrink-0 sm:w-44">
        <span className="absolute inset-x-0 top-1/2 h-px bg-neutral-200" />
        <span className="absolute top-0.5 bottom-0.5 left-1/2 w-px -translate-x-1/2 bg-neutral-300" />
        {taps.map((o, i) => (
          <span key={`${i}-${o}`} style={{ left: at(o), opacity: 0.2 + 0.8 * ((i + 1) / taps.length) }}
            className="absolute top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-neutral-400" />
        ))}
        {/* Where your taps cluster, coloured by how tight that cluster is. */}
        {avg !== null && (
          <span style={{ left: at(avg), background: tone }}
            className="absolute top-0 bottom-0 w-1 -translate-x-1/2 rounded-full transition-all duration-150" />
        )}
      </div>

      <div className="min-w-0 flex-1 leading-tight">
        {avg === null ? (
          <p className="truncate! text-xs text-neutral-400">
            Tap the beat — the pad, or space. A few taps and it reads.
          </p>
        ) : (
          <>
            <p className="truncate! text-sm font-bold tabular-nums" style={{ color: tone }}>
              ± {Math.round(spread!)} ms <span className="font-normal">· {word}</span>
            </p>
            <p className="truncate! text-xs text-neutral-400 tabular-nums"
              title="A few of these milliseconds are your speakers and keyboard, not your hands — the ± above is the one to chase.">
              {lean} · {taps.length} taps
            </p>
          </>
        )}
      </div>

      <span className="hidden shrink-0 text-xs text-neutral-300 lg:inline">esc stops</span>
      <button onClick={() => timing.setOn(false)} aria-label="close the timing meter"
        className="h-8 w-8 shrink-0 rounded-full text-neutral-400 hover:bg-neutral-100 hover:text-neutral-800">✕</button>
    </div>
  );
}
