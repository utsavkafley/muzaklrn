"use client";

import { FretGeo } from "./Fretboard";

const INK = "#18181b";
/** The board inside the position, a shade warmer than the rest of the neck. */
const TINT = "#fdf6e3";

/** The position's rectangle on the neck, in x/y, open strings included at the nut. */
function box(geo: FretGeo, lo: number, span: number) {
  const u0 = lo <= 0 ? geo.fretLine(0) - geo.fretL * 0.7 : geo.fretLine(lo - 1);
  const u1 = geo.fretLine(Math.min(lo + span - 1, geo.maxFret));
  const a = geo.at(u0, geo.across(-0.55)), b = geo.at(u1, geo.across(5.55));
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
}

/** The position's board, tinted: drawn under the notes. It is set from the position buttons, not dragged. */
export function HandTint({ geo, lo, span }: { geo: FretGeo; lo: number; span: number }) {
  return <rect {...box(geo, lo, span)} fill={TINT} rx={10} pointerEvents="none" />;
}

/** The position's outline, over the notes. */
export function HandFrame({ geo, lo, span }: { geo: FretGeo; lo: number; span: number }) {
  return (
    <rect {...box(geo, lo, span)} rx={10} fill="none" stroke={INK} strokeOpacity={0.35} strokeWidth={1.5} pointerEvents="none" />
  );
}
