"use client";

import { useRef } from "react";
import { FretGeo } from "./Fretboard";
import { Grab, dragWindow } from "@/lib/lines";

const INK = "#18181b";
/** The board inside the position, a shade warmer than the rest of the neck. */
const TINT = "#fdf6e3";
/** How far either side of an end still grabs that end, in frets: up to the dots, not over them. */
const EDGE = 0.35;
/** Pointer travel, in frets, that turns a tap on a note into a drag of the window. */
const SLOP = 0.15;

/** The window as something to grab: where it is, and what to do when it's moved or resized. */
export interface Hand {
  lo: number;
  span: number;
  onWindow: (lo: number, span: number) => void;
}

/** The position's rectangle on the neck, in x/y, open strings included at the nut. */
function box(geo: FretGeo, lo: number, span: number) {
  const u0 = lo <= 0 ? geo.fretLine(0) - geo.fretL * 0.7 : geo.fretLine(lo - 1);
  const u1 = geo.fretLine(Math.min(lo + span - 1, geo.maxFret));
  const a = geo.at(u0, geo.across(-0.45)), b = geo.at(u1, geo.across(5.45));
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
}

/**
 * The position's board, tinted: drawn under the notes. With `grab` it shows
 * that it moves: a hand over the middle, and a grip on each end.
 */
export function HandTint({ geo, lo, span, grab = false }: { geo: FretGeo; lo: number; span: number; grab?: boolean }) {
  const r = box(geo, lo, span);
  const glide = "transition-all duration-100 ease-out motion-reduce:transition-none";
  if (!grab) return <rect {...r} fill={TINT} rx={10} pointerEvents="none" />;
  const t = geo.fretL * EDGE;
  const ends = geo.vertical ? [r.y, r.y + r.height] : [r.x, r.x + r.width];
  return (
    <g style={{ touchAction: "none" }}>
      <rect {...r} fill={TINT} rx={10} className={`cursor-grab ${glide}`} />
      {ends.map((u, i) => {
        const strip = geo.vertical
          ? { x: r.x, width: r.width, y: u - t, height: t * 2 }
          : { y: r.y, height: r.height, x: u - t, width: t * 2 };
        const bar = geo.vertical
          ? { x: r.x + r.width / 2 - 14, width: 28, y: u - 2.5, height: 5 }
          : { y: r.y + r.height / 2 - 14, height: 28, x: u - 2.5, width: 5 };
        return (
          <g key={i} className={geo.vertical ? "cursor-ns-resize" : "cursor-ew-resize"}>
            <rect {...strip} fill="transparent" />
            <rect {...bar} rx={2.5} fill={INK} fillOpacity={0.4} className={glide} />
          </g>
        );
      })}
    </g>
  );
}

/** The position's outline, over the notes. */
export function HandFrame({ geo, lo, span }: { geo: FretGeo; lo: number; span: number }) {
  return (
    <rect {...box(geo, lo, span)} rx={10} fill="none" stroke={INK} strokeOpacity={0.35} strokeWidth={1.5} pointerEvents="none" />
  );
}

/**
 * Dragging the window, as handlers for the whole neck: hold it anywhere
 * inside, notes included, to slide it; hold an end to resize it. A press that
 * doesn't travel is still a tap on the note under it.
 */
export function useHandDrag(geo: FretGeo, hand?: Hand) {
  const held = useRef<{ id: number; grab: Grab; lo: number; span: number; x: number; y: number; perPx: number } | null>(null);
  /** The press became a drag, so the click it ends with isn't one. */
  const dragged = useRef(false);
  if (!hand) return {};
  const { lo, span, onWindow } = hand;

  const down = (e: React.PointerEvent<SVGSVGElement>) => {
    dragged.current = false;
    if (!e.isPrimary || e.button !== 0) return;
    const f = geo.fretAt(e), s = geo.stringAt(e);
    if (s < -0.45 || s > 5.45) return;
    // Fret 7 is its middle, so its lines are at 6.5 and 7.5; the window at the nut takes in the open strings.
    const a = lo <= 0 ? -0.2 : lo - 0.5, b = lo + span - 0.5;
    const grab: Grab | null = Math.abs(f - a) <= EDGE ? "lo" : Math.abs(f - b) <= EDGE ? "hi" : f > a && f < b ? "move" : null;
    if (!grab) return;
    // Frets per pixel, fixed for the whole drag: a neck that rescales under it can't fight the pointer.
    const far = geo.fretAt({ clientX: e.clientX + 100, clientY: e.clientY + 100, currentTarget: e.currentTarget });
    held.current = { id: e.pointerId, grab, lo, span, x: e.clientX, y: e.clientY, perPx: (far - f) / 100 };
  };
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const h = held.current;
    if (h?.id !== e.pointerId) return;
    const by = (geo.vertical ? e.clientY - h.y : e.clientX - h.x) * h.perPx;
    if (!dragged.current) {
      if (Math.abs(by) < SLOP) return;
      dragged.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const next = dragWindow(h.grab, h.lo, h.span, by);
    if (next.lo !== lo || next.span !== span) onWindow(next.lo, next.span);
  };
  const end = (e: React.PointerEvent<SVGSVGElement>) => {
    if (held.current?.id === e.pointerId) held.current = null;
  };
  return {
    onPointerDown: down, onPointerMove: move, onPointerUp: end, onPointerCancel: end,
    // Let go outside the neck before the drag took hold: no button, no drag.
    onPointerEnter: (e: React.PointerEvent<SVGSVGElement>) => { if (!e.buttons) held.current = null; },
    onClickCapture: (e: React.MouseEvent) => {
      if (dragged.current) e.stopPropagation();
      dragged.current = false;
    },
  };
}
