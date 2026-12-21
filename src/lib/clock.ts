// The bar on the audio clock, for anything drawn in time with the sound.

import { swung } from "./audio";

/** One bar on the clock: when it starts, how long an eighth is, whose turn. */
export interface BarClock {
  start: number;
  secPerEighth: number;
  countIn: boolean;
  /** Echo's answering bar: the app is silent and you play. */
  yours: boolean;
  /** Which bar of a multi-bar phrase this is. */
  part: number;
  /** How late the offbeats fall: 0 straight, a third for swing. */
  swing?: number;
  /** Everything has dropped out and you hold the time: show nothing. */
  silent?: boolean;
}

/**
 * How far into the bar `now` is, in written eighths: exactly 3 as the "and"
 * of 2 sounds, however late swing makes it.
 */
export function eighthsIn(bar: BarClock, now: number): number {
  const beats = (now - bar.start) / bar.secPerEighth / 2;
  const whole = Math.floor(beats), part = beats - whole;
  const off = swung(0.5, bar.swing ?? 0);
  return whole * 2 + (part < off ? part / off : 1 + (part - off) / (1 - off));
}
