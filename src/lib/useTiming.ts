"use client";

import { useCallback, useState } from "react";
import { Metronome, audioCtx } from "./audio";

/** Past this far from any beat a tap is a slip, not a reading: it's dropped. */
const WILD = 250;
/** Taps kept: enough to show a lean, few enough that a fix shows up within a bar or two. */
const KEEP = 24;
/** A lean smaller than this is inside the noise — call it on the beat. */
export const DEAD_ON = 8;

export interface Timing {
  on: boolean;
  setOn: (on: boolean) => void;
  /** Score a tap against the click. */
  tap: () => void;
  /** Recent offsets in ms — under the beat is early, over it is late. Newest last. */
  taps: number[];
  /** The lean: where your taps sit on average, once there are a few. */
  avg: number | null;
  /** The steadiness: how far a tap typically falls from your own average. */
  spread: number | null;
  clear: () => void;
}

/**
 * Tapping along with the click, scored. The metronome already knows when
 * every beat was scheduled; a tap is placed against the nearest of them.
 *
 * Two numbers come out, and the second is the one that matters. The lean
 * says you are ahead of the click or behind it — some of which is your
 * computer's own lag, however carefully we take it off. The spread says how
 * far a tap lands from your own average, and nothing but your hands decides
 * that: it is the honest measure of steady time.
 */
export function useTiming(met: React.RefObject<Metronome | null>): Timing {
  const [on, setArmed] = useState(false);
  const [taps, setTaps] = useState<number[]>([]);

  const clear = useCallback(() => setTaps([]), []);
  const setOn = useCallback((next: boolean) => {
    setArmed(next);
    setTaps([]);
  }, []);

  const tap = useCallback(() => {
    const m = met.current;
    if (!m?.running) return;
    const ac = audioCtx();
    // A click is heard a little after it is scheduled. Take that lag off the
    // tap before placing it, so the speakers don't make you look late.
    const heard = ac.outputLatency || ac.baseLatency || 0;
    const off = m.tapOffset(ac.currentTime - heard);
    if (off === null || Math.abs(off) > WILD) return;
    setTaps((t) => [...t, off].slice(-KEEP));
  }, [met]);

  const avg = taps.length >= 3 ? taps.reduce((a, b) => a + b, 0) / taps.length : null;
  const spread = avg === null ? null : taps.reduce((a, b) => a + Math.abs(b - avg), 0) / taps.length;

  return { on, setOn, tap, taps, avg, spread, clear };
}
