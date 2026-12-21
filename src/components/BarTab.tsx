"use client";

import { RefObject, useEffect, useRef, useState } from "react";
import { audioCtx } from "@/lib/audio";
import { BarClock, eighthsIn } from "@/lib/clock";
import { RiffNote } from "@/lib/riffs";

const INK = "#18181b";
const AMBER = "#f59e0b";
const TOP = 12, GAP = 11, HEIGHT = 86;
const STRINGS = "EADGBe";

/** Which time round the clock this bar is sounding, and whose turn it is. */
export interface TabNow { n: number; yours: boolean }

/** Across the bar, in percent, so a bar is any width and its numbers stay one size. */
const across = (eighth: number) => 3 + ((Math.min(eighth, 8) + 0.5) / 8.5) * 95;
const lineY = (s: number) => TOP + (5 - s) * GAP;

/** A note as tab writes it: 9/12 slides, 9b11 bends up, r9 lets a bend down, ~ is vibrato. */
function written(x: RiffNote) {
  if (x.tech === "slide" && x.to !== undefined) return `${x.fret}${x.to > x.fret ? "/" : "\\"}${x.to}`;
  if (x.tech === "bend" && x.to !== undefined) return `${x.fret}b${x.to}`;
  if (x.tech === "release") return `r${x.fret}`;
  if (x.tech === "hammer") return `h${x.fret}`;
  if (x.tech === "pull") return `p${x.fret}`;
  if (x.tech === "vibrato") return `${x.fret}~`;
  return String(x.fret);
}

/**
 * One bar as tab: high e on top, the beats counted underneath. While `now` is
 * set a line runs across it in time and the note sounding is lit: amber when
 * the app plays, black when it's your turn.
 */
export default function BarTab({ notes, now, clock, letters = "" }: {
  /** Timed from the top of this bar. */
  notes: RiffNote[];
  now: TabNow | null;
  clock: RefObject<BarClock[]>;
  /** Classes that show the string names, for a bar that starts a row. */
  letters?: string | null;
}) {
  const head = useRef<SVGLineElement>(null);
  const [at, setAt] = useState<{ n: number; slot: number } | null>(null);
  const n = now?.n ?? null;

  useEffect(() => {
    if (n === null) return;
    let raf = 0;
    // The bar this time round, kept: the next one belongs to another BarTab.
    let bar: BarClock | undefined;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const t = audioCtx().currentTime;
      bar ??= [...clock.current].reverse().find((b) => b.start <= t + 0.03);
      if (!bar || bar.countIn || bar.silent || !head.current) return;
      const x = Math.min(8, Math.max(0, eighthsIn(bar, t)));
      head.current.setAttribute("x1", `${across(x)}%`);
      head.current.setAttribute("x2", `${across(x)}%`);
      head.current.style.visibility = "visible";
      const slot = Math.floor(x);
      setAt((a) => (a?.n === n && a.slot === slot ? a : { n, slot }));
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [n, clock]);

  const slot = at && at.n === n ? at.slot : null;
  const lit = (x: RiffNote) => slot !== null && x.at <= slot && slot < x.at + x.len;
  const color = now?.yours ? INK : AMBER;
  return (
    <svg width="100%" height={HEIGHT} className="block" role="img"
      aria-label={`tab: ${notes.map((x) => `${STRINGS[x.string]} string ${written(x)}`).join(", ") || "rest"}`}>
      {Array.from({ length: 6 }, (_, s) => (
        <line key={s} x1="0" x2="100%" y1={lineY(s)} y2={lineY(s)} stroke="#e0dedb" />
      ))}
      <line x1="100%" x2="100%" y1={lineY(5)} y2={lineY(0)} stroke="#a8a29e" strokeWidth={2} />
      {letters !== null && (
        <g className={letters}>
          {[...STRINGS].map((l, s) => (
            <text key={s} x={0} y={lineY(s) + 3} fontSize={8.5} fill="#a8a29e" stroke="#fff" strokeWidth={4} paintOrder="stroke">{l}</text>
          ))}
        </g>
      )}
      {[0, 1, 2, 3].map((b) => (
        <text key={b} x={`${across(b * 2)}%`} y={HEIGHT - 4} fontSize={9} textAnchor="middle" fill="#a8a29e">{b + 1}</text>
      ))}
      {n !== null && (
        <line key={n} ref={head} y1={lineY(5) - 7} y2={lineY(0) + 7} stroke={color} strokeWidth={2.5} strokeLinecap="round"
          style={{ visibility: "hidden" }} />
      )}
      {notes.map((x, i) => (
        // The fret sits on its beat; where a slide or bend goes to trails after it.
        <text key={i} x={`${across(x.at)}%`} y={lineY(x.string) + 4.5} fontSize={13} fontWeight={700}
          {...(written(x).length > 3 ? { textAnchor: "start", dx: -7 } : { textAnchor: "middle" })}
          fill={lit(x) ? (now?.yours ? INK : "#b45309") : INK} stroke={lit(x) ? "#fef3c7" : "#fff"} strokeWidth={lit(x) ? 9 : 6}
          strokeLinejoin="round" paintOrder="stroke">{written(x)}</text>
      ))}
    </svg>
  );
}
