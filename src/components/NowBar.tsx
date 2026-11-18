"use client";

import TimingMeter from "./TimingMeter";
import { Timing } from "@/lib/useTiming";

/** One side of the band: the big thing, what it's called, and its colour. */
export interface NowSide {
  /** A chord's numeral, or the count under your foot. */
  big: string;
  /** Under it, smaller: the chord's name, or what's being drilled. */
  sub?: string;
  color?: string;
}

interface Props {
  /** Beats in a bar — four, or whatever the drill's meter is. */
  beats: number;
  /** The beat sounding, counted from 0; null between bars. */
  beat: number | null;
  /** Beats left of the count-in, or null once the music is in. */
  countIn: number | null;
  now: NowSide | null;
  /** What's coming, and how many beats away it is. */
  next: (NowSide & { in: number }) | null;
  /** Your bar: the app has gone quiet and you answer it. */
  yours?: boolean;
  /** Where you are in the loop: "bar 2 of 4", "× 3 times round". */
  where?: string | null;
  bpm: number;
  setBpm: (bpm: number) => void;
  onStop: () => void;
  /** Tapping along, scored: armed from here, and read on a second row. */
  timing: Timing;
}

/**
 * The band across the foot of the screen while anything is playing: the
 * pulse, the chord under your fingers now, the one coming and how long you
 * have, and the tempo — all of it reachable without letting go of the neck.
 * Once the click starts this is the only part of the page you need, so it
 * follows you down the page rather than scrolling away.
 */
export default function NowBar({ beats, beat, countIn, now, next, yours, where, bpm, setBpm, onStop, timing }: Props) {
  const live = countIn === null;
  // The controls sit beside the chord where there's room, and drop to a row
  // of their own on a phone rather than squeezing it out.
  const controls = (
    <>
      {where && <span className="hidden text-xs tabular-nums text-neutral-400 lg:inline">{where}</span>}
      {/* Am I actually on the beat? The answer opens below. */}
      <button onClick={() => timing.setOn(!timing.on)} aria-pressed={timing.on}
        title="tap along and see where your time really sits"
        className={`h-9 rounded-full px-3 text-xs transition-colors ${
          timing.on ? "bg-neutral-800 text-neutral-50" : "text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"}`}>
        timing
      </button>
      {/* Tempo without typing: nudge it while you play. */}
      <div className="flex items-center rounded-full border border-neutral-200">
        <button onClick={() => setBpm(bpm - 5)} aria-label="slower"
          className="h-9 w-8 rounded-l-full text-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900">−</button>
        <span className="w-9 text-center text-sm font-bold tabular-nums text-neutral-900">{bpm}</span>
        <button onClick={() => setBpm(bpm + 5)} aria-label="faster"
          className="h-9 w-8 rounded-r-full text-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900">+</button>
      </div>
      <button onClick={onStop} aria-label="stop"
        className="h-9 rounded-full bg-amber-400 px-4 text-sm font-bold text-neutral-950 hover:bg-amber-300">
        stop
      </button>
    </>
  );
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-neutral-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto max-w-4xl">
      <div className="flex items-center gap-3 px-3 pt-2 pb-1 sm:gap-6 sm:px-5 sm:pb-2">
        {/* The pulse. Grey while counting in, dark on your own bar. */}
        <div aria-hidden className="flex shrink-0 items-center gap-1.5">
          {Array.from({ length: beats }, (_, i) => (
            <span key={i} className="flex h-3.5 w-3.5 items-center justify-center">
              <span className={`rounded-full transition-all duration-75 ${
                beat === i ? "h-3.5 w-3.5" : "h-2 w-2"
              } ${
                beat !== i ? "bg-neutral-200" : !live ? "bg-neutral-400" : yours ? "bg-neutral-900" : "bg-amber-500"
              }`} />
            </span>
          ))}
        </div>

        <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-5">
          {!live ? (
            <p className="flex items-baseline gap-2">
              <span className="text-3xl font-bold tabular-nums text-neutral-900">{countIn}</span>
              <span className="text-sm text-neutral-400">count in</span>
            </p>
          ) : (
            <>
              {now && (
                <div className="flex min-w-0 items-center gap-2">
                  {now.color && (
                    <span aria-hidden className="h-8 w-1.5 shrink-0 rounded-full" style={{ background: now.color }} />
                  )}
                  <div className="min-w-0 leading-tight">
                    <div className="truncate text-2xl font-bold text-neutral-900">{now.big}</div>
                    {now.sub && <div className="truncate text-xs text-neutral-500">{now.sub}</div>}
                  </div>
                </div>
              )}
              {yours && (
                <span className="shrink-0 rounded-full bg-neutral-900 px-2.5 py-1 text-sm font-bold text-neutral-50">
                  your turn
                </span>
              )}
              {next && (
                <div className="hidden min-w-0 items-center gap-2 sm:flex">
                  <span aria-hidden className="text-lg text-neutral-300">→</span>
                  {next.color && (
                    <span aria-hidden className="h-5 w-1.5 shrink-0 rounded-full opacity-60" style={{ background: next.color }} />
                  )}
                  <div className="min-w-0 leading-tight">
                    <div className="truncate text-base font-bold text-neutral-600">{next.big}</div>
                    <div className="truncate text-xs text-neutral-400 tabular-nums">
                      {next.sub} · in {next.in} beat{next.in === 1 ? "" : "s"}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="hidden shrink-0 items-center gap-1.5 sm:flex sm:gap-3">{controls}</div>
      </div>

      {/* On a phone the same controls get their own line under the chord. */}
      <div className="flex items-center justify-end gap-1.5 px-3 pb-2 sm:hidden">{controls}</div>

      {timing.on && <TimingMeter timing={timing} bpm={bpm} />}
      </div>
    </div>
  );
}
