"use client";

import { useRef } from "react";

/** Taps further apart than this start a new count: a pause means a new tempo. */
const STALE = 2500;

/**
 * Tap a tempo in instead of typing it. Each tap after the first reports the
 * average of the last few gaps, so the number settles as you keep tapping —
 * the way you'd count a song in before playing it.
 */
export function useTapTempo(onBpm: (bpm: number) => void) {
  const taps = useRef<number[]>([]);
  return () => {
    const now = performance.now();
    const recent = taps.current.filter((t) => now - t < STALE);
    taps.current = [...recent, now].slice(-5);
    const t = taps.current;
    if (t.length < 2) return;
    const avg = (t[t.length - 1] - t[0]) / (t.length - 1);
    onBpm(Math.round(60000 / avg));
  };
}
