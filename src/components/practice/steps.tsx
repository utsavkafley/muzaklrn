import { formulaOf } from "@/lib/compass";
import { DiatonicChord } from "@/lib/harmony";
import { ANY_STRINGS, Feel, NEAREST, Placed, Segment, placeShapes, shapeLines, shapeOrder, toneLines } from "@/lib/lines";
import { RiffNote } from "@/lib/riffs";
import { CHALLENGES, licksFor, placeLick } from "@/lib/licks";
import { STRING_SETS, homeFret } from "@/lib/shapes";
import { SLIDE_STRINGS, connectLine, neighbours } from "@/lib/solo";
import { Check, Pills, Tip } from "@/components/ui";
import { Phrase, PracticeCtx } from "./types";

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
      <Pills label="strings" options={SETS} value={sel.low} onPick={(low) => onPick({ ...sel, low })} />
      <span aria-hidden className="h-4 w-px bg-neutral-200" />
      <Pills label="lowest note" options={BOTTOMS} value={sel.bottom} onPick={(bottom) => onPick({ ...sel, bottom })} />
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

// ---------- Play over it ----------

/** The three rhythms kept: one note a beat, two, or only the offbeats. */
const FEELS: { feel: Feel; name: string; tip: string }[] = [
  { feel: "x-x-x-x-", name: "♩ quarters", tip: "One note per beat: steady, so the chord changes do the talking." },
  { feel: "xxxxxxxx", name: "♫ eighths", tip: "Two notes per beat: a running line." },
  { feel: ".x.x.x.x", name: "offbeats", tip: "Only the “ands”: count 1-and-2-and and play on each “and”." },
];

type As = "backing" | "line" | "shapes" | "connect" | "licks";
const AS: { value: As; label: string }[] = [
  { value: "backing", label: "backing only" },
  { value: "line", label: "chord tones" },
  { value: "shapes", label: "triad shapes" },
  { value: "connect", label: "connect boxes" },
  { value: "licks", label: "licks" },
];

export interface PlaySel {
  as: As;
  feel: Feel;
  low: number;
  bottom: number;
  /** The string the slide between boxes sits on. */
  slide: number;
  lick: string;
  challenge: number;
  /** The app plays, then leaves you the same number of bars. */
  trade: boolean;
}

/** A stored selection from an older version may lack fields or hold dropped options: fill and repair it. */
export const fixSel = (raw: unknown): PlaySel => {
  const s = (raw ?? {}) as Partial<PlaySel>;
  return {
    as: AS.some((a) => a.value === s.as) ? s.as! : "line",
    feel: FEELS.some((f) => f.feel === s.feel) ? s.feel! : FEELS[0].feel,
    low: typeof s.low === "number" ? s.low : ANY_STRINGS,
    bottom: typeof s.bottom === "number" ? s.bottom : NEAREST,
    slide: SLIDE_STRINGS.some((x) => x.value === s.slide) ? s.slide! : 3,
    lick: typeof s.lick === "string" ? s.lick : "",
    challenge: typeof s.challenge === "number" ? s.challenge : 0,
    trade: s.trade === true,
  };
};

const lickOf = (ctx: PracticeCtx, id: string) => {
  const all = licksFor(ctx.pent);
  return all.find((l) => l.id === id) ?? all[0];
};

/** What the app plays over the progression, or null when it leaves the space to you. */
export function phraseOf(ctx: PracticeCtx, sel: PlaySel): Phrase | null {
  if (sel.as === "line") {
    return overBars(ctx, `tones-${sel.feel}-${ctx.lo}`, "Chord tones", (bars) => toneLines(bars, ctx.lo, sel.feel, "none", ctx.span));
  }
  if (sel.as === "shapes") {
    return overBars(ctx, `shapes-${sel.low}-${sel.bottom}-${ctx.lo}`, "Triad shapes",
      (bars) => shapeLines(bars, sel.low, ctx.lo, sel.bottom, ctx.span));
  }
  if (sel.as === "connect") {
    const pair = ctx.boxes && neighbours(ctx.boxes, ctx.lo);
    if (!pair) return null;
    const notes = connectLine(pair[0], pair[1], sel.slide, ctx.keyPc);
    return { id: `connect-${pair[0].lo}-${sel.slide}`, name: "Connect boxes", fixed: true, lands: true, frames: pair, notesFor: () => notes };
  }
  if (sel.as === "licks") {
    const l = lickOf(ctx, sel.lick);
    const { notes, lo, span } = placeLick(l, homeFret(ctx.keyPc));
    return { id: `lick-${l.id}`, name: l.name, fixed: true, lands: true, frames: [{ lo, span }], notesFor: () => notes };
  }
  return null;
}

/** The panel: what the app plays over the progression, and what you do about it. */
export function PlayOptions({ ctx, sel, setSel }: { ctx: PracticeCtx; sel: PlaySel; setSel: (s: PlaySel) => void }) {
  const pick = (p: Partial<PlaySel>) => {
    const next = { ...sel, ...p };
    setSel(next);
    ctx.preview(phraseOf(ctx, next));
  };
  const bars = barsOf_(ctx, null);
  const idx = ctx.bar % bars.length;
  const placed = sel.as === "shapes" ? placeShapes(bars, sel.low, ctx.lo, sel.bottom, ctx.span)[idx]?.[0] : null;
  const pair = sel.as === "connect" && ctx.boxes ? neighbours(ctx.boxes, ctx.lo) : null;
  const lick = lickOf(ctx, sel.lick);
  return (
    <div className="space-y-3">
      <Pills label="what the app plays" options={AS} value={sel.as} onPick={(as) => pick({ as })} />

      {sel.as === "backing" && (
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
            <p className="text-center text-base font-bold text-neutral-900">{CHALLENGES[sel.challenge % CHALLENGES.length]}</p>
            <button onClick={() => setSel({ ...sel, challenge: (sel.challenge + 1) % CHALLENGES.length })}
              className="text-sm text-neutral-500 underline underline-offset-4 hover:text-neutral-900">another limit</button>
          </div>
      )}
      {sel.as === "line" && (
        <>
          <Pills label="rhythm" options={FEELS.map((f) => ({ value: f.feel, label: f.name }))} value={sel.feel} onPick={(feel) => pick({ feel })} />
          <Tip>{FEELS.find((f) => f.feel === sel.feel)?.tip}</Tip>
        </>
      )}
      {sel.as === "shapes" && (
        <>
          <ShapePicker sel={sel} onPick={(s) => pick(s)} />
          <ShapeName seg={bars[idx]?.[0]} placed={placed} ctx={ctx} />
          <Tip>“Nearest” keeps the hand still; a fixed lowest note is one inversion to learn.</Tip>
        </>
      )}
      {sel.as === "connect" && (pair ? (
        <>
          <div className="flex flex-wrap items-center justify-center gap-x-2">
            <span className="text-xs text-neutral-500">slide on the</span>
            <Pills label="string to slide on" options={SLIDE_STRINGS} value={sel.slide} onPick={(slide) => pick({ slide })} />
          </div>
          <Tip>
            <b className="text-neutral-900">{pair[0].name} into {pair[1].name}.</b> Diamonds are the notes both share. Climb, slide across, turn round, slide home.
          </Tip>
        </>
      ) : (
        <div className="space-y-2 text-center">
          <Tip>The five boxes belong to the pentatonic scales. Switch to one to join them up.</Tip>
          <button onClick={ctx.toPent} className="rounded-full bg-neutral-800 px-4 py-2 text-sm text-neutral-50 hover:bg-neutral-700">
            play the {ctx.pent === "minorPent" ? "minor" : "major"} pentatonic
          </button>
        </div>
      ))}
      {sel.as === "licks" && (
        <>
          <Pills label="lick" options={licksFor(ctx.pent).map((l) => ({ value: l.id, label: l.name }))} value={lick.id} onPick={(id) => pick({ lick: id })} />
          <Tip>{lick.tip}</Tip>
        </>
      )}

      {sel.as !== "backing" && (sel.as !== "connect" || pair) && (
        <Check checked={sel.trade} onChange={(trade) => setSel({ ...sel, trade })}>Trade: the app plays, then leaves you the same number of bars</Check>
      )}
    </div>
  );
}
