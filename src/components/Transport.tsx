"use client";

import { ReactNode } from "react";
import { Check, Pills, PopUp } from "./ui";
import { CLICKS, ClickMode } from "@/lib/groove";
import { useTapTempo } from "@/lib/useTapTempo";

/** One side of the band: the big thing, what it's called, and its colour. */
export interface NowSide {
  /** A chord's name, or the count under your foot. */
  big: string;
  /** Beside it, smaller: the chord's numeral, or what's being drilled. */
  sub?: string;
  color?: string;
}

/** The one tempo, click and feel, shared by the progression and the drills. */
export interface Time {
  bpm: number;
  setBpm: (bpm: number) => void;
  click: ClickMode;
  setClick: (c: ClickMode) => void;
  swing: boolean;
  setSwing: (on: boolean) => void;
}

interface Props {
  time: Time;
  playing: boolean;
  onPlay: () => void;
  onStop: () => void;
  /** Nothing to play. */
  disabled?: boolean;
  /** Beats in a bar. */
  beats?: number;
  /** The beat sounding, counted from 0; null between bars. */
  beat?: number | null;
  /** Beats left of the count-in, or null once the music is in. */
  countIn?: number | null;
  now?: NowSide | null;
  /** What's coming, and how many beats away it is. */
  next?: (NowSide & { in: number }) | null;
  /** Where you are in the loop: "bar 2 of 4". */
  where?: string | null;
  /** One more button, beside the tempo. */
  extra?: ReactNode;
  /** The tab to follow, on a phone, where the sheet is a scroll away from the neck. */
  tab?: ReactNode;
}

/**
 * The transport, always at the foot of the screen: play, the tempo and the
 * click, and while anything plays the pulse, the chord in your hands and the
 * one coming. It is the only place any of them live, so there is one thing to
 * reach for, and it follows you down the page.
 */
export default function Transport({
  time, playing, onPlay, onStop, disabled, beats = 4, beat = null, countIn = null, now, next, where, extra, tab,
}: Props) {
  const { bpm, setBpm } = time;
  const tap = useTapTempo(setBpm);
  const live = playing && countIn === null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-neutral-200 bg-white">
      {/* The mood of the bar playing, along the top edge. */}
      <div aria-hidden className="absolute inset-x-0 -top-1 h-1 transition-colors duration-300"
        style={{ background: live && now?.color ? now.color : "transparent" }} />
      <div className="mx-auto max-w-5xl px-4 py-2.5">
        {playing && tab && <div className="mb-2 sm:hidden">{tab}</div>}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-2 sm:gap-x-4">
          <button onClick={playing ? onStop : onPlay} disabled={disabled}
            className={`order-2 h-11 w-20 shrink-0 sm:w-24 rounded-full text-base font-bold transition-colors disabled:opacity-30 sm:order-none ${
              playing ? "bg-amber-400 text-neutral-950 hover:bg-amber-300" : "bg-neutral-900 text-white hover:bg-neutral-700"}`}>
            {playing ? "Stop" : "Play"}
          </button>

          {playing && (
            <div className="flex w-full min-w-0 items-center gap-4 sm:w-auto sm:flex-1">
              {/* The pulse. Grey while counting in. */}
              <div aria-hidden className="flex shrink-0 items-center gap-1">
                {Array.from({ length: beats }, (_, i) => (
                  <span key={i} className="flex h-3.5 w-3.5 items-center justify-center">
                    <span className={`rounded-full transition-all duration-75 ${beat === i ? "h-3.5 w-3.5" : "h-2 w-2"} ${
                      beat !== i ? "bg-neutral-200" : live ? "bg-amber-500" : "bg-neutral-400"}`} />
                  </span>
                ))}
              </div>
              {!live ? (
                <p className="text-2xl font-bold text-neutral-900 tabular-nums">{countIn}</p>
              ) : now && (
                <p className="flex min-w-0 items-baseline gap-2 whitespace-nowrap">
                  <span className="text-2xl font-bold text-neutral-900">{now.big}</span>
                  {now.sub && <span className="truncate text-sm text-neutral-500">{now.sub}</span>}
                </p>
              )}
              {live && next && (
                <p className="ml-auto flex items-baseline gap-1.5 whitespace-nowrap text-neutral-500 sm:ml-0">
                  <span aria-hidden className="text-neutral-300">→</span>
                  <b className="text-base">{next.big}</b>
                  <span className="text-sm tabular-nums" title={`in ${next.in} beats`}>{next.in}</span>
                </p>
              )}
              {live && where && <span className="ml-auto hidden text-xs text-neutral-400 tabular-nums md:inline">{where}</span>}
            </div>
          )}

          <div className="order-3 ml-auto flex items-center gap-1">
            {extra}
            <button onClick={() => setBpm(bpm - 5)} aria-label="slower"
              className="h-10 w-9 rounded-full text-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900">−</button>
            <input key={bpm} defaultValue={bpm} aria-label="tempo in beats per minute" inputMode="numeric" autoComplete="off" maxLength={3}
              onFocus={(e) => e.target.select()}
              onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
              onBlur={(e) => {
                const n = parseInt(e.target.value, 10);
                // Not a number: back to the tempo there was. A new one redraws the box.
                e.target.value = String(bpm);
                if (Number.isFinite(n)) setBpm(n);
              }}
              className="w-11 rounded-md bg-transparent text-center text-lg font-bold text-neutral-900 tabular-nums" />
            <button onClick={() => setBpm(bpm + 5)} aria-label="faster"
              className="h-10 w-9 rounded-full text-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900">+</button>
            <PopUp label="click and feel" button={<MetronomeIcon />}>
              <Pills label="click" options={CLICKS} value={time.click} onPick={time.setClick} />
              <p className="text-center text-xs text-neutral-500">{CLICKS.find((c) => c.value === time.click)?.tip}</p>
              <div className="flex items-center justify-between border-t border-neutral-100 pt-3">
                <Check checked={time.swing} onChange={time.setSwing}>swing</Check>
                <button onClick={tap} title="tap a few times in time to set the tempo"
                  className="rounded-full bg-neutral-100 px-4 py-2 text-sm text-neutral-700 hover:bg-neutral-200">tap tempo</button>
              </div>
            </PopUp>
          </div>
        </div>
      </div>
    </div>
  );
}

function MetronomeIcon() {
  return (
    <svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor"
      strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M9.5 3h5l4.5 18H5z" />
      <path d="M12 17 17 7" />
      <circle cx={15.2} cy={10.6} r={1.3} fill="currentColor" />
      <path d="M7 17h10" />
    </svg>
  );
}
