import { formulaOf } from "@/lib/compass";
import { DiatonicChord } from "@/lib/harmony";
import { ANY_STRINGS, Feel, NEAREST, Placed, Segment, placeShapes, shapeLines, shapeOrder, toneLines } from "@/lib/lines";
import { RiffNote } from "@/lib/riffs";
import { STRING_SETS } from "@/lib/shapes";
import { Phrase, PracticeCtx, defineStep } from "./types";

/** A chord as a segment: its pitch classes in this key, root first, each named as the chord names it. */
const seg = (ctx: PracticeCtx, c: DiatonicChord): Segment => ({
  pcs: c.tones.map((t) => (ctx.keyPc + t) % 12),
  labels: Object.fromEntries(formulaOf(c, ctx.scale, "chord").tones.map((t) => [t.semis, t.label])),
});
/** The progression as segments, or — with none — the chord in focus (else I) on its own. */
const barsOf_ = (ctx: PracticeCtx, alone: DiatonicChord | null): Segment[][] =>
  ctx.progression.length
    ? ctx.progression.map((cs) => cs.map((c) => seg(ctx, c)))
    : [[seg(ctx, alone ?? ctx.focus ?? ctx.chordOf({ degree: 0, kind: ctx.kind }))]];

function Toggle<T extends string | number>({ options, value, onPick }: {
  options: { value: T; label: string }[];
  value: T;
  onPick: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap justify-center gap-1 text-sm">
      {options.map((o) => (
        <button key={String(o.value)} onClick={() => onPick(o.value)} aria-pressed={value === o.value}
          className={`rounded-full px-3 py-1 transition-colors ${
            value === o.value ? "bg-neutral-800 text-neutral-50" : "text-neutral-500 hover:text-neutral-800"
          }`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * A step over the progression from a line maker: one line per bar, or —
 * with no progression — the chord in focus on its own. The next bar's first
 * notes are ringed: where the change lands.
 */
function overBars(
  ctx: PracticeCtx, id: string, name: string, make: (bars: Segment[][]) => RiffNote[][],
  numbered = false,
): Phrase {
  const lines = make(barsOf_(ctx, null));
  const many = ctx.progression.length > 0;
  return {
    id, name, roles: true, numbered,
    notesFor: (chord, idx) => (many ? lines[idx % lines.length] : make(barsOf_(ctx, chord))[0]),
    targetAfter: (idx) => {
      if (!many || lines.length < 2) return [];
      // A note pushed across the barline is where the next chord comes in; else the next bar's first notes.
      const pushed = lines[idx % lines.length].filter((x) => x.at + x.len > 8);
      if (pushed.length) return pushed;
      const next = lines[(idx + 1) % lines.length];
      const first = Math.min(...next.map((x) => x.at));
      return next.filter((x) => x.at === first);
    },
  };
}

const SETS = [{ value: ANY_STRINGS, label: "any strings" }, ...STRING_SETS.map((s) => ({ value: s.low, label: s.label }))];
const BOTTOMS = [
  { value: NEAREST, label: "nearest" },
  { value: 0, label: "root lowest" },
  { value: 1, label: "3rd lowest" },
  { value: 2, label: "5th lowest" },
];

interface ShapeSel { low: number; bottom: number }

/**
 * Which triad shape: on which strings, and which note lowest. The strings
 * keep the hand in one place; the lowest note fixes one grip, to learn it
 * chord after chord.
 */
function ShapePicker({ sel, onPick }: { sel: ShapeSel; onPick: (s: ShapeSel) => void }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
      <Toggle options={SETS} value={sel.low} onPick={(low) => onPick({ ...sel, low })} />
      <span aria-hidden className="h-4 w-px bg-neutral-200" />
      <Toggle options={BOTTOMS} value={sel.bottom} onPick={(bottom) => onPick({ ...sel, bottom })} />
    </div>
  );
}

/** The shape on show, named: its strings, and its notes low to high — each one found on the neck on hover. */
function ShapeName({ seg, placed, ctx }: { seg: Segment | undefined; placed: Placed | null | undefined; ctx: PracticeCtx }) {
  if (!seg || !placed) return null;
  const strings = STRING_SETS.find((x) => x.low === placed.s)?.label;
  const names = shapeOrder(seg, placed).split(" ");
  return (
    <p className="text-center text-xs text-neutral-500">
      shape <b className="text-neutral-800">{strings}</b>
      <span className="mx-1.5 text-neutral-300">·</span>
      {placed.frets.map((f, i) => {
        const at = { string: placed.s + i, fret: f };
        const lit = ctx.hovered?.string === at.string && ctx.hovered.fret === at.fret;
        return (
          <span key={i} onMouseEnter={() => ctx.spot({ at: [at] })} onMouseLeave={() => ctx.spot(null)}
            className={`mx-px inline-block min-w-5 cursor-default rounded-md px-1 tabular-nums ${
              lit ? "bg-amber-300 text-neutral-950" : "text-neutral-800 hover:bg-amber-200"}`}>{names[i]}</span>
        );
      })}
      <span className="ml-1.5 text-neutral-400">low to high</span>
    </p>
  );
}

// ---------- Chord tones ----------

/** The three rhythms kept: one note a beat, two, or only the offbeats. */
const FEELS: { feel: Feel; name: string; tip: string }[] = [
  { feel: "x-x-x-x-", name: "♩ quarters", tip: "One note per beat: steady, so the chord changes do the talking." },
  { feel: "xxxxxxxx", name: "♫ eighths", tip: "Two notes per beat: a running line." },
  { feel: ".x.x.x.x", name: "offbeats", tip: "Only the “ands”: count 1-and-2-and and play on each “and”." },
];

const AS = [{ value: "line", label: "single notes" }, { value: "shapes", label: "triad shapes" }] as const;

interface ToneSel { as: "line" | "shapes"; feel: Feel; low: number; bottom: number }

/** A stored selection from an older version may lack fields or hold dropped options: fill and repair it. */
const fix = (s: Partial<ToneSel> | null | undefined): ToneSel => ({
  as: s?.as === "shapes" ? "shapes" : "line",
  feel: FEELS.some((f) => f.feel === s?.feel) ? s!.feel! : FEELS[0].feel,
  low: typeof s?.low === "number" ? s.low : ANY_STRINGS,
  bottom: typeof s?.bottom === "number" ? s.bottom : NEAREST,
});

/**
 * Each chord of the progression inside the position, played one of two
 * ways: its notes as a line in a rhythm, or as a three-string triad shape.
 */
export const chordTones = defineStep<ToneSel>({
  id: "tones",
  label: "Chord tones",
  how: "Press play: each bar plays its chord's notes inside the position, so you hear where the chord tones sit. Play along, then try it on your own.",
  initial: fix(null),
  phrase: (raw, sel0) => {
    const sel = fix(sel0);
    return sel.as === "shapes"
      ? overBars(raw, `shapes-${sel.low}-${sel.bottom}-${raw.lo}`, "Triad shapes",
        (bars) => shapeLines(bars, sel.low, raw.lo, sel.bottom, raw.span))
      : overBars(raw, `tones-${sel.feel}-${raw.lo}`, "Chord tones",
        (bars) => toneLines(bars, raw.lo, sel.feel, "none", raw.span));
  },
  Options: ({ ctx, sel: sel0, setSel }) => {
    const sel = fix(sel0);
    const pick = (next: ToneSel) => {
      setSel(next);
      ctx.preview(chordTones.phrase(ctx, next));
    };
    const bars = barsOf_(ctx, null);
    const idx = ctx.bar % bars.length;
    const placed = sel.as === "shapes" ? placeShapes(bars, sel.low, ctx.lo, sel.bottom, ctx.span)[idx]?.[0] : null;
    return (
      <div className="space-y-2">
        <Toggle options={[...AS]} value={sel.as} onPick={(as) => pick({ ...sel, as })} />
        {sel.as === "line" ? (
          <>
            <Toggle options={FEELS.map((f) => ({ value: f.feel, label: f.name }))} value={sel.feel}
              onPick={(feel) => pick({ ...sel, feel })} />
            <p className="text-center text-xs text-neutral-600">{FEELS.find((f) => f.feel === sel.feel)?.tip}</p>
          </>
        ) : (
          <>
            <ShapePicker sel={sel} onPick={(s) => pick({ ...sel, ...s })} />
            <ShapeName seg={bars[idx]?.[0]} placed={placed} ctx={ctx} />
            <p className="text-center text-xs text-neutral-600">
              Strings: which three strings the shape sits on. Lowest note: “nearest” keeps the hand still; picking 1, 3 or 5 fixes one inversion to learn.
            </p>
          </>
        )}
      </div>
    );
  },
});

export const STEPS = [chordTones];
