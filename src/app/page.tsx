"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import BeatLine from "@/components/BeatLine";
import Fretboard, { FbNote, FretGeo } from "@/components/Fretboard";
import ProgressionStrip from "@/components/ProgressionStrip";
import RiffLayer from "@/components/RiffLayer";
import { HandFrame, HandTint } from "@/components/HandWindow";
import { Metronome, SWING, Voice, audioCtx, click, pluck, sticks, strumNoise } from "@/lib/audio";
import { MODES, parentLabel } from "@/lib/modes";
import { NoteName, fretNotesFor, midiAt, noteIndex, parseNote, pitchAt, spellInterval, spellNote } from "@/lib/theory";
import {
  ChordKind, ChordRef, DiatonicChord, INTERVALS, KINDS, MOOD_FILL, MOOD_TINT, Mood,
  buildOrTriad, diatonicChords, noteMood, scaleOf, spelled, variantsOf, voicing,
} from "@/lib/harmony";
import { Bar, presetsFor } from "@/lib/progressions";
import { fretTip } from "@/lib/fretTips";
import { RiffNote, barsOf } from "@/lib/riffs";
import { barOf, usePhrasePlayer } from "@/lib/usePhrasePlayer";
import Practice from "@/components/practice/Practice";
import Drills from "@/components/Drills";
import NowBar from "@/components/NowBar";
import { reveal } from "@/lib/reveal";
import { useTapTempo } from "@/lib/useTapTempo";
import Routine, { RoutineStep } from "@/components/Routine";
import Strumming from "@/components/Strumming";
import ChordShapes from "@/components/ChordShapes";
import { PlaySel, fixSel, phraseOf } from "@/components/practice/steps";
import { Phrase, PracticeCtx } from "@/components/practice/types";
import { homeFret } from "@/lib/shapes";
import { SPAN, windowFrets } from "@/lib/lines";
import { formulaOf } from "@/lib/compass";
import { DrillSettings } from "@/lib/drills";
import { fingeringsFor } from "@/lib/fingerings";
import { CLICKS, ClickMode, PATTERNS, clickOn, hitAt, patternOf, silentBar } from "@/lib/groove";
import { CHALLENGES } from "@/lib/licks";
import { dayNumber } from "@/lib/log";
import { Position, SLIDE_STRINGS, SOLOS, boxKind, boxShape, boxesFor, neighbours, shapeAt, soloOf } from "@/lib/solo";
import { loadSession, saveSession } from "@/lib/session";

const MAX_FRET = 15;
const COUNT_OFF = 4;
/** The clock runs in sixteenths, so a strumming pattern can use any of them. */
const SUBS = 4;
const BAR = 4 * SUBS;
const BARS = 4;
const MAX_BARS = 16;
const clampBpm = (n: number) => Math.max(30, Math.min(240, Math.round(n)));
const sameSet = (a: number[], b: number[]) => a.length === b.length && a.every((x) => b.includes(x));
const emptyStrip = (): Bar[] => Array.from({ length: BARS }, () => []);

/** The twelve keys, spelled the way they're usually written. */
const KEYS = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
/** A stored key as one of KEYS: the same spelling, else the same pitch, else null. */
const asKey = (text: string): string | null => {
  const pc = parseNote(text);
  if (!pc) return null;
  return KEYS.find((k) => spellNote(k) === spellNote(text)) ?? KEYS.find((k) => parseNote(k) === pc) ?? null;
};

const INK = "#18181b";
/** A note's name counted from a chord it isn't in: a passing note, so a ♭6 rather than a ♯5. */
const AROUND = ["1", "♭2", "2", "♭3", "3", "4", "♭5", "5", "♭6", "6", "♭7", "7"];

/**
 * Strum a chord, returning every voice so a stop can cut it. Down runs low to
 * high through all of it; up catches the top strings, high to low.
 */
function strum(midis: number[], when: number, vol = 0.24, up = false, dur = 1.6): Voice[] {
  const order = up ? [...midis].reverse().slice(0, 4) : midis;
  return order.map((m, i) => pluck(m, when + i * (up ? 0.009 : 0.012), dur, vol * (1 - i * 0.06)));
}

/** Whether a scale can carry chords: seven notes, and a nameable triad on every one. */
const canBuild = (shown: number[]) => !!diatonicChords("C", shown)?.every(Boolean);
/** Out-of-key shapes worth offering on a bar. */
const SHAPES_OFFERED = ["maj", "min", "7", "m7", "maj7", "sus4", "dim"];

const noSubscribe = () => () => {};

export default function Page() {
  // The last session lives in this browser's storage, so the app itself is
  // drawn in the browser only; the server sends the heading.
  const client = useSyncExternalStore(noSubscribe, () => true, () => false);
  return (
    <div className="mx-auto flex max-w-4xl flex-col items-center gap-8 px-4 pt-8 pb-32 sm:gap-10 sm:pt-12">
      <header className="text-center">
        <h1 className="text-3xl font-bold text-neutral-900">muzaklrn</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Pick a key, press play, and play along. Or let today&apos;s 15 minutes set it up for you.
        </p>
      </header>
      {client ? <App /> : <p className="text-sm text-neutral-400">Loading…</p>}
    </div>
  );
}

function App() {
  const [initial] = useState(() => loadSession(canBuild));
  const [text, setText] = useState(() => asKey(initial.key) ?? "C");
  const note = parseNote(text);
  const name = spellNote(text);
  /** The notes being played, in semitones above the root: what the neck shows and the drills use. */
  const [shown, setShown] = useState<number[]>(initial.shown);
  /** The seven-note scale the chords are built from. Playing a pentatonic leaves it alone. */
  const [base, setBase] = useState<number[]>(initial.base);
  const toggle = (semis: number) => {
    const next = shown.includes(semis) ? shown.filter((x) => x !== semis) : [...shown, semis].sort((a, b) => a - b);
    setShown(next);
    // Edited into another seven-note scale, the chords follow.
    if (canBuild(next)) setBase(next);
  };
  const mode = MODES.find((m) => sameSet(m.intervals.slice(1), base)) ?? null;
  const scale = useMemo(() => scaleOf(base), [base]);
  const solo = soloOf(shown);
  const whole = sameSet(shown, base);
  /** The pentatonic on the neck, else the one that fits the home chord. */
  const boxes_ = boxKind(shown);
  const pent = boxes_ ?? (base.includes(4) ? "majorPent" : "minorPent");
  const minor = pent === "minorPent";

  /** Which kind of chord the chord row offers: triads, sevenths, sus. */
  const [kind, setKind] = useState<ChordKind>(initial.kind);
  const chords = useMemo(() => (name ? diatonicChords(name, base, kind) : null), [name, base, kind]);
  const chordOf = (ref: ChordRef) => buildOrTriad(name!, scale!, ref);

  /** The chord tones panel's options. */
  const [sel, setSel] = useState<PlaySel>(() => fixSel(initial.sel));
  const [drill, setDrill] = useState<DrillSettings>(initial.drill);

  // ---- the position: five frets, picked from buttons ----
  /** The fret the position was set to, or null for the key's home position. */
  const [loPick, setLoPick] = useState<number | null>(initial.lo);
  const boxes = useMemo(() => (note && boxes_ ? boxesFor(noteIndex(note), boxes_) : null), [note, boxes_]);
  // A pentatonic's positions are its boxes. Otherwise one starts on each scale
  // note of the low E string, named for the open-chord shape it sits around.
  const keyPcs = note ? [0, ...shown].map((s) => (noteIndex(note) + s) % 12) : [];
  const positions: Position[] = boxes ?? (note
    ? Array.from({ length: MAX_FRET + 2 - SPAN }, (_, f) => f).filter((f) => keyPcs.includes(pitchAt(0, f)))
      .map((f) => ({ lo: f, span: SPAN, name: shapeAt(noteIndex(note), f, minor) }))
    : []);
  const nearest = (want: number) => positions.reduce<Position>(
    (a, b) => (Math.abs(b.lo - want) < Math.abs(a.lo - want) ? b : a), positions[0] ?? { lo: 0, span: SPAN, name: "" });
  const homePos = positions.find((p) => p.box === 1) ?? nearest(note ? Math.max(0, homeFret(noteIndex(note)) - 1) : 0);
  const { lo, span } = loPick === null ? homePos : nearest(loPick);

  // ---- progression ----
  // Bars hold degrees and kinds, not chords, so a progression follows the key
  // and the mode: I–IV–V–I in Dorian is a different, real thing.
  const [bars, setBars] = useState<Bar[]>(initial.bars);
  /** The bar the next tapped chord lands in; null once every bar is full. */
  const [target, setTarget] = useState<number | null>(() => nextEmpty(initial.bars, -1));
  /** The chord last tapped, shown on the neck while nothing plays and no bar holds a chord. */
  const [held, setHeld] = useState<ChordRef | null>(null);
  /** The bar shown on the neck while nothing plays: the one last filled or picked. */
  const [viewBar, setViewBar] = useState<number | null>(null);

  /** Which shape each chord is played with, by name; the first is the easiest. */
  const [grips, setGrips] = useState<Record<string, number>>(initial.grips);
  const shapesOf = (c: DiatonicChord) => {
    const shapes = note ? fingeringsFor(note, c) : [];
    return { chord: c, shapes, pick: shapes.length ? (grips[c.name] ?? 0) % shapes.length : 0 };
  };
  /** A chord as the strings of its shape sound it, low to high. */
  const midisOf = (c: DiatonicChord) => {
    const { shapes, pick } = shapesOf(c);
    return shapes[pick] ? shapes[pick].grip.flatMap((f, s) => (f < 0 ? [] : [midiAt(s, f)])) : voicing(note!, c);
  };

  const audition = (ref: ChordRef) => {
    if (!note || !scale) return;
    strum(midisOf(chordOf(ref)), audioCtx().currentTime);
    setHeld(ref);
  };

  const tapChord = (ref: ChordRef) => {
    audition(ref);
    if (target === null) return;
    const next = bars.map((b, i) => (i === target ? [ref] : b));
    setBars(next);
    setViewBar(target);
    // On to the next empty bar, wrapping; none left and the strip is done.
    setTarget(nextEmpty(next, target));
  };

  /** Swap the chord in the bar on show for another on the same root. */
  const reshape = (bar: number, ref: ChordRef) => {
    audition(ref);
    setBars(bars.map((b, i) => (i === bar ? [ref, ...b.slice(1)] : b)));
    setViewBar(bar);
  };

  const pickBar = (i: number) => {
    setViewBar(i);
    setTarget(i);
  };
  const emptyBar = (i: number) => {
    setBars(bars.map((b, k) => (k === i ? [] : b)));
    setTarget(i);
  };
  const addBar = () => {
    if (bars.length >= MAX_BARS) return;
    setBars([...bars, []]);
    setTarget(bars.length);
  };
  const removeBar = () => {
    if (bars.length <= 1) return;
    const next = bars.slice(0, -1);
    setBars(next);
    setViewBar(null);
    setTarget(nextEmpty(next, next.length - 1));
  };

  const loadPreset = (p: Bar[]) => {
    setBars(p);
    setTarget(null);
    setViewBar(null);
  };

  const clearStrip = () => {
    setBars(emptyStrip());
    setTarget(0);
    setHeld(null);
    setViewBar(null);
  };

  // ---- the one tempo: the metronome, the progression and the drills all use it ----
  const [bpmText, setBpmText] = useState(String(initial.bpm));
  const parsedBpm = parseInt(bpmText, 10);
  const bpm = Number.isFinite(parsedBpm) ? clampBpm(parsedBpm) : 90;
  const setBpm = (n: number) => setBpmText(String(clampBpm(n)));
  const tapTempo = useTapTempo(setBpm);

  // ---- the groove: the right hand, the click, and the feel ----
  const [swing, setSwing] = useState(initial.swing);
  const [clickMode, setClickMode] = useState<ClickMode>(initial.click);
  const [pattern, setPattern] = useState(initial.pattern);
  const [chordsOn, setChordsOn] = useState(initial.chordsOn);
  /** Number the notes from the chord playing, or always from the key. */
  const [count, setCount] = useState(initial.count);
  const groove = useRef({ clickMode, pattern, chordsOn, trade: sel.trade });
  useEffect(() => {
    groove.current = { clickMode, pattern, chordsOn, trade: sel.trade };
  }, [clickMode, pattern, chordsOn, sel.trade]);

  // Everything above is the session: kept so a reload comes back to it.
  useEffect(() => {
    saveSession({ key: text, shown, base, kind, bars, bpm, swing, click: clickMode, pattern, chordsOn, count, grips, lo: loPick, sel, drill });
  }, [text, shown, base, kind, bars, bpm, swing, clickMode, pattern, chordsOn, count, grips, loPick, sel, drill]);

  const [running, setRunning] = useState(false);
  /** The beat sounding now (0-3), whether it is still the count-in, and which bar and half of it is playing (bar -1 for none). */
  const [beat, setBeat] = useState<{ sub: number; countIn: boolean; bar: number; half: number; silent: boolean; yours: boolean } | null>(null);

  const met = useRef<Metronome | null>(null);
  const voices = useRef<Voice[]>([]);
  /** The last strum, choked by the next. */
  const strummed = useRef<Voice[]>([]);
  /** Phrases on the clock: bars for the beat line, notes for the neck. */
  const player = usePhrasePlayer(voices);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  /** Where the next start begins, and where the progression is now: pause and play picks up at its bar. */
  const resumeAt = useRef(0);
  const atBar = useRef(0);
  /** What the clock plays, kept current for a tick callback that outlives renders. */
  const prog = useRef<{ bar: number; halves: number[][]; chord: DiatonicChord }[]>([]);
  /** The phrase on the neck, for the same tick callback. */
  const phraseNow = useRef<Phrase | null>(null);
  /** The neck, brought into view when the click starts. */
  const neckRef = useRef<HTMLDivElement>(null);
  /** Stops the drills' own click when the progression's starts. */
  const drillStop = useRef<(() => void) | null>(null);

  useEffect(() => {
    prog.current = note && name && scale
      ? bars.flatMap((b, bar) => (b.length
        ? [{
          bar,
          halves: b.map((ref) => midisOf(buildOrTriad(name, scale, ref))),
          chord: buildOrTriad(name, scale, b[0]),
        }]
        : []))
      : [];
    // midisOf reads only the key and the shapes picked, both listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note, name, scale, bars, grips]);
  useEffect(() => {
    // A different progression starts from its top.
    resumeAt.current = 0;
  }, [note, scale, bars]);

  const silence = () => {
    met.current?.stop();
    voices.current.forEach((v) => v.stop());
    voices.current = [];
    timers.current.forEach(clearTimeout);
    timers.current = [];
    player.reset();
  };

  const stop = () => {
    resumeAt.current = atBar.current;
    silence();
    setRunning(false);
    setBeat(null);
  };

  const start = () => {
    drillStop.current?.();
    if (!met.current) met.current = new Metronome();
    const m = met.current;
    m.bpm = bpm;
    m.swing = swing ? SWING : 0;
    m.beatsPerBar = 4;
    m.subsPerBeat = SUBS;
    // Every start counts in with sticks for a bar. Then the click, the
    // strumming pattern and the phrase, each of which may sit a bar out.
    m.onTick = (t) => {
      const g = groove.current;
      const countIn = t.count < COUNT_OFF * SUBS;
      const beatNum = Math.floor(t.sub / SUBS);
      const onBeat = t.sub % SUBS === 0;
      const barNum = Math.floor(t.count / BAR) - 1;
      const silent = !countIn && silentBar(g.clickMode, barNum);
      const p = prog.current;
      const ph = phraseNow.current;
      const idx = p.length ? (Math.max(barNum, 0) + resumeAt.current) % p.length : 0;
      const b = !countIn && p.length ? p[idx] : null;
      const half = b && b.halves.length === 2 && beatNum >= 2 ? 1 : 0;
      // Trading: a written phrase takes turns with you; a line through the
      // chords plays the progression once (four bars at most), then you do.
      const turn = ph?.fixed ? barsOf(ph.notesFor(null, 0)) : Math.min(Math.max(p.length, 1), 4);
      const yours = !countIn && !!ph && g.trade && Math.floor(barNum / turn) % 2 === 1;

      if (onBeat) {
        if (countIn) voices.current.push(sticks(t.when));
        else if (clickOn(g.clickMode, barNum, beatNum)) voices.current.push(click(t.when, beatNum === 0));
      }
      if (b && t.sub === 0) atBar.current = idx;
      if (b && g.chordsOn && !silent) {
        const pat = patternOf(g.pattern);
        let hit = hitAt(pat, t.sub);
        // The second chord of a split bar is always heard arriving.
        if (hit === "-" && b.halves.length === 2 && t.sub === BAR / 2) hit = "D";
        if (hit !== "-") {
          strummed.current.forEach((v) => v.stop(t.when));
          const accent = hit === "D" || hit === "U";
          if (hit === "x") {
            strummed.current = [];
            voices.current.push(strumNoise(t.when, t.sub % 2 === 1));
          } else {
            // Chords sit back when a phrase is out front.
            strummed.current = strum(b.halves[half], t.when, (ph && !yours ? 0.11 : 0.2) * (accent ? 1.15 : 0.7),
              hit === "U" || hit === "u", pat.short ? 0.2 : 1.6);
            voices.current.push(...strummed.current);
          }
        }
      } else if (silent && t.sub === 0) {
        strummed.current.forEach((v) => v.stop(t.when));
        strummed.current = [];
      }
      if (t.sub === 0) {
        // A phrase may run several bars: play the part this bar is on.
        let notes: RiffNote[] = [];
        let part = 0;
        if (!countIn && ph) {
          const all = ph.notesFor(b ? b.chord : null, idx);
          part = barNum % barsOf(all);
          notes = barOf(all, part);
        }
        player.bar({ start: t.when, secPerEighth: 60 / m.bpm / 2, countIn, yours, part, swing: m.swing, silent },
          !countIn && ph && !yours && !silent ? notes : null);
      }
      if (voices.current.length > 200) voices.current = voices.current.slice(-200);
      if (!onBeat) return;
      // Ticks are scheduled ahead; move the display when the sound lands.
      const beatNow = { sub: beatNum, countIn, bar: b ? b.bar : -1, half, silent, yours };
      const delay = Math.max(0, (t.when - audioCtx().currentTime) * 1000);
      timers.current.push(setTimeout(() => setBeat(beatNow), delay));
      if (timers.current.length > 32) timers.current = timers.current.slice(-32);
    };
    m.start();
    setRunning(true);
    reveal(neckRef.current);
  };

  // Tempo edits land on the running click straight away.
  useEffect(() => {
    if (!met.current) return;
    met.current.bpm = bpm;
    met.current.swing = swing ? SWING : 0;
  }, [bpm, swing]);

  // Leaving the page takes the click, and everything it scheduled, with it.
  useEffect(() => () => {
    met.current?.stop();
    voices.current.forEach((v) => v.stop());
    timers.current.forEach(clearTimeout);
  }, []);

  // ---- the neck ----
  // Playing, the neck follows the bar; otherwise it shows the bar last picked
  // (else the first with a chord), else the chord last tapped.
  const playing = beat && beat.bar >= 0 && bars[beat.bar]?.length ? { bar: beat.bar, half: beat.half } : null;
  const firstBar = bars.findIndex((b) => b.length);
  const stillBar = viewBar !== null && bars[viewBar]?.length ? viewBar : firstBar;
  const shownBar = running ? (playing ? playing.bar : -1) : stillBar;
  const shownRef = shownBar >= 0
    ? bars[shownBar][running && playing ? playing.half : 0] ?? bars[shownBar][0]
    : running ? null : held;
  const chord = name && scale && shownRef ? chordOf(shownRef) : null;
  const mood: Mood | null = running && chord ? chord.mood : null;

  // The chords in playing order, so the band at the foot of the screen can
  // say what's coming and count you into it.
  const order = bars.flatMap((b, bar) => b.map((_, half) => ({ bar, half, beats: b.length === 2 ? 2 : 4 })));
  const nowIdx = beat && beat.bar >= 0 ? order.findIndex((o) => o.bar === beat.bar && o.half === beat.half) : -1;
  const after = nowIdx >= 0 && order.length > 1 ? order[(nowIdx + 1) % order.length] : null;
  const comingUp = after && name && scale ? chordOf(bars[after.bar][after.half]) : null;
  const beatsLeft = nowIdx >= 0 && beat ? order[nowIdx].half * 2 + order[nowIdx].beats - beat.sub : 0;

  // The home chord's notes decide every note's mood; with no seven-note scale
  // there is no home chord, and only the tonic itself is home.
  const homeTones = scale ? [scale[0], scale[2], scale[4]] : [0];
  /** A dot's colour: black for the tonic, the note's mood otherwise. */
  const gripFill = (string: number, fret: number) => {
    const iv = note ? (pitchAt(string, fret) - noteIndex(note) + 12) % 12 : -1;
    return iv === 0 ? INK : MOOD_FILL[noteMood(iv, homeTones)];
  };
  /** Everything in play: the notes on the neck and the ones the chords are built from. */
  const inKey = [...new Set([...shown, ...base])].sort((a, b) => a - b);
  // A note clicked stays explained (until closed); otherwise the note under the pointer is.
  const [hover, setHover] = useState<{ string: number; fret: number } | null>(null);
  const [pinned, setPinned] = useState<{ string: number; fret: number } | null>(null);
  const looked = pinned ?? hover;
  const lookedPc = looked ? pitchAt(looked.string, looked.fret) : null;
  const tip = looked && note && name
    ? fretTip(looked.string, looked.fret, { keyPc: noteIndex(note), keyName: name, shown: inKey, homeTones, chord, maxFret: MAX_FRET })
    : null;
  const pin = (n: FbNote) =>
    setPinned((p) => (p && p.string === n.string && p.fret === n.fret ? null : { string: n.string, fret: n.fret }));

  /** A phrase note the key doesn't hold (a blue note) gets its interval as a label. */
  const outsideLabel = (string: number, fret: number) => {
    if (!note) return null;
    const iv = (pitchAt(string, fret) - noteIndex(note) + 12) % 12;
    if (iv === 0 || inKey.includes(iv)) return null;
    return INTERVALS.find((x) => x.semis === iv)!.label.replace("♭5", "♯4");
  };

  /** Play a phrase once, now, without the metronome — unless it is already running. */
  const preview = (p: Phrase | null) => {
    if (!running && p) player.preview(p, bpm, swing ? SWING : 0);
  };

  // What the chord tones panel sees of the page.
  const showIdx = shownBar >= 0 ? bars.slice(0, shownBar).filter((b) => b.length).length : 0;
  const practiceCtx: PracticeCtx | null = note && name && scale && chords
    ? {
      note, name, keyPc: noteIndex(note), scale, shown, mode, kind, chordOf, focus: chord,
      progression: bars.filter((b) => b.length).map((b) => b.map(chordOf)),
      bar: showIdx, lo, span, fillFor: gripFill, preview, spot: () => {}, hovered: hover,
      boxes, pent, toPent: () => { setShown(SOLOS.find((x) => x.id === pent)!.notes); setLoPick(null); },
    }
    : null;
  const raw = practiceCtx ? phraseOf(practiceCtx, sel) : null;
  /** The phrase with every note numbered the way the neck is: from the chord playing, or from the key. */
  const relabel = (c: DiatonicChord | null) => (x: RiffNote): RiffNote => {
    const iv = (pitchAt(x.string, x.fret) - noteIndex(note!) + 12) % 12;
    if (count === "chord" && c) return { ...x, label: x.label ?? AROUND[(iv - c.semis + 12) % 12] };
    return { ...x, label: iv === 0 ? "1" : spelled(iv, inKey).label };
  };
  const phrase: Phrase | null = raw && {
    ...raw,
    notesFor: (c, i) => raw.notesFor(c, i).map(relabel(c)),
    ...(raw.targetAfter ? { targetAfter: (i: number) => raw.targetAfter!(i).map(relabel(null)) } : {}),
  };
  const phraseNotes = phrase ? phrase.notesFor(chord, showIdx) : [];
  const targets = phrase?.targetAfter?.(showIdx) ?? [];
  const phraseBars = barsOf(phraseNotes);
  const hitsByPart = Array.from({ length: phraseBars }, (_, k) =>
    phraseNotes.filter((x) => x.at >= k * 8 && x.at < k * 8 + 8).map((x) => x.at - k * 8));
  /** Where the hand goes: the position picked, unless the phrase has its own. */
  const frames = phrase?.frames ?? [{ lo, span }];
  const pair = sel.as === "connect" && boxes ? neighbours(boxes, lo) : null;
  const dots: FbNote[] = note && name
    ? neckDots({
      key: note, keyName: name, shown, extra: base.filter((x) => !shown.includes(x)), homeTones, chord, lookedPc,
      quiet: !!phrase, frames, byChord: count === "chord",
      formula: chord && scale ? formulaOf(chord, scale, "chord") : null,
    })
    : [];
  // The chord after the bar on show, and where its notes sit in the position:
  // drawn dashed, so you can see what stays, what moves, and where to go.
  const chordBars = practiceCtx?.progression ?? [];
  // A written phrase is the same over every chord, so there it would only be in the way.
  const nextUp = !phrase?.fixed && chordBars.length > 1 && shownBar >= 0
    ? chordBars[(showIdx + 1) % chordBars.length][0] : null;
  const nextChord = nextUp && note
    ? {
      name: nextUp.name,
      tones: Array.from({ length: 6 }, (_, s) => windowFrets(lo, span).map((f) => ({ string: s, fret: f }))).flat()
        .filter((x) => nextUp.tones.includes((pitchAt(x.string, x.fret) - noteIndex(note) + 12) % 12)),
    }
    : null;

  useEffect(() => {
    phraseNow.current = phrase;
  });

  const overlay = practiceCtx
    ? (geo: FretGeo) => (
      <>
        {frames.map((f, i) => <HandFrame key={i} geo={geo} lo={f.lo} span={f.span} />)}
        <RiffLayer geo={geo} notes={phraseNotes} lands={phrase?.lands} events={player.events}
          live={running || player.previewing} colorOf={gripFill} outside={outsideLabel}
          numbered={phrase?.numbered !== false} targets={targets}
          next={nextChord} spotlight={null} />
        {/* The notes two neighbouring boxes share, one on every string: the doors between them. */}
        {pair?.[1].pairs!.map(([f], s) => {
          const { x, y } = geo.pos(s, f), d = geo.R * 1.75;
          return <path key={s} d={`M${x} ${y - d}L${x + d} ${y}L${x} ${y + d}L${x - d} ${y}Z`} fill="none"
            stroke="#d97706" strokeWidth={2.5} strokeLinejoin="round" pointerEvents="none" />;
        })}
      </>
    )
    : undefined;
  const underlay = practiceCtx
    ? (geo: FretGeo) => <>{frames.map((f, i) => <HandTint key={i} geo={geo} lo={f.lo} span={f.span} />)}</>
    : undefined;

  // Each different chord of the progression once, with the shapes to hold it.
  const gripRow = name && scale
    ? [...new Map(bars.flat().map((ref) => chordOf(ref)).map((c) => [c.name, shapesOf(c)])).values()] : [];
  const editRef = !running && stillBar >= 0 ? bars[stillBar][0] ?? null : null;
  const presets = mode ? presetsFor(mode.id) : [];

  /** Set the page up for a step of the daily routine, in the key and mode already picked. */
  const setUp = (step: RoutineStep) => {
    stop();
    drillStop.current?.();
    const day = dayNumber();
    const pentNotes = SOLOS.find((x) => x.id === pent)!.notes;
    if (!bars.some((b) => b.length) && presets.length) loadPreset((presets.find((p) => !p.name && p.bars.length >= 4) ?? presets[0]).bars);
    if (step === "drill") {
      setClickMode("all");
      setDrill({ ...drill, sequence: day % 2 ? "threes" : "straight", picking: (["alternate", "legato", "economy"] as const)[day % 3] });
    } else if (step === "rhythm") {
      setClickMode("backbeat");
      setChordsOn(false);
      setPattern(PATTERNS[1 + (day % (PATTERNS.length - 1))].id);
      setSel({ ...sel, as: "backing" });
    } else {
      setClickMode("all");
      setChordsOn(true);
      if (!boxes_) setShown(pentNotes);
      setLoPick(null);
      setSel(step === "connect"
        ? { ...sel, as: "connect", trade: true, slide: SLIDE_STRINGS[day % SLIDE_STRINGS.length].value }
        : { ...sel, as: "backing", challenge: day % CHALLENGES.length });
    }
    // After the page has redrawn with it all in place.
    setTimeout(() => document.getElementById(step === "drill" ? "practice" : step === "rhythm" ? "strum" : "neck")
      ?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  const selectCls = "rounded-lg border border-neutral-300 bg-white px-3 py-2 text-base font-bold text-neutral-900 focus:border-amber-500";

  /** The click and the feel, shared by the progression and the drills, so shown with both. */
  const clickRow = (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
        <Choice label="Click" options={CLICKS} value={clickMode} onPick={(v) => setClickMode(v as ClickMode)} />
        <label className="flex items-center gap-1.5 text-sm text-neutral-700">
          <input type="checkbox" checked={swing} onChange={(e) => setSwing(e.target.checked)} className="h-4 w-4 accent-neutral-800" />
          swing
        </label>
      </div>
      <p className="text-center text-xs text-neutral-500">{CLICKS.find((c) => c.value === clickMode)?.tip}</p>
    </div>
  );

  return (
    <>
      {/* The mood of the bar playing, across the top of the page. */}
      <div aria-hidden className="fixed inset-x-0 top-0 h-1.5 transition-colors duration-300"
        style={{ background: mood ? MOOD_FILL[mood] : "transparent" }} />

      <section aria-label="key, mode, position and tempo" className="w-full space-y-4">
        <div className="flex flex-wrap items-end justify-center gap-x-3 gap-y-3 sm:gap-x-5">
          <label className="flex flex-col gap-1 text-xs font-bold tracking-wide text-neutral-500 uppercase">
            Key
            <select value={text} onChange={(e) => { setText(e.target.value); setLoPick(null); setPinned(null); }} className={selectCls}>
              {KEYS.map((k) => <option key={k} value={k}>{spellNote(k)}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold tracking-wide text-neutral-500 uppercase">
            Mode
            <select value={mode?.id ?? "custom"} className={`${selectCls} max-w-56 sm:max-w-none`}
              onChange={(e) => {
                const m = MODES.find((x) => x.id === e.target.value);
                if (!m) return;
                setBase(m.intervals.slice(1));
                // A pentatonic on the neck stays there; only the chords change.
                if (!solo) setShown(m.intervals.slice(1));
              }}>
              {MODES.map((m) => <option key={m.id} value={m.id}>{m.name}{m.alias ? ` (${m.alias})` : ""}</option>)}
              {!mode && <option value="custom" disabled>your own notes</option>}
            </select>
          </label>
          <div className="flex flex-col gap-1">
            <span id="tempo-l" className="text-xs font-bold tracking-wide text-neutral-500 uppercase">Tempo</span>
            <div className="flex items-center gap-2" role="group" aria-labelledby="tempo-l">
              <input
                value={bpmText}
                onChange={(e) => setBpmText(e.target.value.replace(/\D/g, "").slice(0, 3))}
                onBlur={() => setBpmText(String(bpm))}
                aria-label="tempo in beats per minute"
                inputMode="numeric"
                autoComplete="off"
                className="w-16 rounded-lg border border-neutral-300 bg-white px-2 py-2 text-center text-base font-bold tabular-nums text-neutral-900 focus:border-amber-500"
              />
              <span className="text-sm text-neutral-500">bpm</span>
              <button onClick={tapTempo} title="tap a few times in time to set the tempo"
                className="rounded-lg border border-neutral-300 px-3 py-2 text-sm text-neutral-600 hover:border-neutral-500">tap tempo</button>
            </div>
          </div>
          <button
            onClick={running ? stop : start}
            aria-pressed={running}
            className={`flex h-11 items-center gap-2 rounded-full px-5 text-sm font-bold transition-colors ${
              running ? "bg-amber-400 text-neutral-950" : "bg-neutral-800 text-neutral-50 hover:bg-neutral-700"
            }`}
          >
            <MetronomeIcon />
            {running ? "Stop" : "Play"}
          </button>
        </div>

        {!note && (
          <p role="alert" className="text-center text-sm font-bold text-rose-700">
            “{text}” isn&apos;t a note name. Pick a key from the list.
          </p>
        )}

        {mode && (
          <div className="mx-auto max-w-2xl space-y-1 text-center text-sm text-neutral-600">
            <p>
              <b className="text-neutral-900">{name} {mode.name}</b>: {mode.vibe}{" "}
              {mode.dropped
                ? <>The {parentLabel(mode)} plus the <b>{mode.added.join(" and ")}</b>, with its {mode.dropped} flattened to <b>{mode.character}</b>.</>
                : <>It&apos;s the {parentLabel(mode)} plus the <b>{mode.added.join(" and ")}</b>; the <b>{mode.character}</b> gives it its sound.</>}
            </p>
            <p className="hidden text-neutral-500 sm:block">{mode.tidbit}</p>
          </div>
        )}

        {/* What to play over the chords: the whole mode, or a pentatonic or blues scale on the same root. */}
        <Choice label="Play" options={[
          { value: "mode", label: mode ? `all of ${mode.name}` : "the whole scale" },
          ...SOLOS.map((x) => ({ value: x.id as string, label: x.label })),
        ]} value={whole ? "mode" : solo?.id ?? ""}
          onPick={(id) => { setShown(SOLOS.find((x) => x.id === id)?.notes ?? base); setLoPick(null); setPinned(null); }} />
        {solo && (
          <p className="text-center text-xs text-neutral-500">
            The chords still come from {name} {mode?.name ?? "your scale"}. The pale dots are its other notes.
          </p>
        )}

        {/* The position: one per scale note on the low E string. */}
        {note && (
          <div className="flex flex-wrap items-center justify-center gap-1.5" role="group" aria-label="position on the neck">
            <span className="mr-1 text-xs font-bold tracking-wide text-neutral-500 uppercase">Position</span>
            {positions.map((p) => (
              <button key={p.lo} onClick={() => setLoPick(p.lo)} aria-pressed={p.lo === lo}
                title={p.box && boxes_ ? boxShape(boxes_, p.box) : undefined}
                className={`rounded-full px-3 py-1 text-sm tabular-nums transition-colors ${
                  p.lo === lo ? "bg-neutral-800 text-neutral-50" : "border border-neutral-200 text-neutral-600 hover:border-neutral-400"}`}>
                {p.name} <span className="opacity-60">{p.lo}–{p.lo + p.span - 1}</span>{p.lo === homePos.lo ? " · home" : ""}
              </button>
            ))}
          </div>
        )}

        <div className="flex justify-center">
          <BeatLine clock={player.clock} live={running || player.previewing} steps={phrase ? 8 : 4} hits={phrase ? hitsByPart : []} />
        </div>
      </section>

      <Routine onSetup={setUp} onDone={() => { stop(); drillStop.current?.(); }} nav={
        // Straight to a section: the page is long on a phone.
        <nav aria-label="sections" className="flex gap-1 text-sm">
          {[["neck", "Neck"], ["chords", "Chords"], ["strum", "Strum"], ["play", "Play"], ["practice", "Drill"]].map(([id, label]) => (
            <a key={id} href={`#${id}`} className="rounded-full px-3 py-1 font-semibold text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900">{label}</a>
          ))}
        </nav>
      } />

      {note && name && (
        <div id="neck" className="w-full scroll-mt-16 space-y-3">
          <Choice label="Number notes from" options={[{ value: "chord", label: "the chord" }, { value: "key", label: "the key" }]}
            value={count} onPick={(v) => setCount(v === "key" ? "key" : "chord")} />
          {/* The neck breaks out of the page's column for room: stood up on a
              phone so the dots stay finger-sized, lying down and scaled to fit
              on anything wider. */}
          <div ref={neckRef} className="relative left-1/2 w-[min(calc(100vw-2rem),76rem)] -translate-x-1/2">
            <div className="sm:hidden">
              <Fretboard notes={dots} maxFret={MAX_FRET} vertical overlay={overlay} underlay={underlay}
                onNoteHover={(n) => setHover(n ? { string: n.string, fret: n.fret } : null)} onNoteClick={pin} />
            </div>
            <div className="hidden sm:block">
              <Fretboard notes={dots} maxFret={MAX_FRET} fit overlay={overlay} underlay={underlay}
                onNoteHover={(n) => setHover(n ? { string: n.string, fret: n.fret } : null)} onNoteClick={pin} />
            </div>
          </div>
          <NotePanel tip={tip} pinned={!!pinned} onClose={() => setPinned(null)} />
        </div>
      )}

      {note && name && (
        <div className="w-full space-y-5">
          {/* The notes in play: a mode sets them; tap one to edit them. */}
          <div className="space-y-1.5">
            <p className="text-center text-xs text-neutral-500">Notes you&apos;re playing. Tap one to add it or leave it out.</p>
            <div className="flex flex-wrap justify-center gap-2">
              {INTERVALS.map(({ semis }) => {
                const iv = spelled(semis, inKey);
                const on = shown.includes(semis);
                return (
                  <button key={semis} onClick={() => toggle(semis)} aria-pressed={on}
                    aria-label={`${iv.label} (${spellInterval(name, iv.semis, iv.steps)})`}
                    className={`flex w-11 flex-col items-center rounded-xl border py-1.5 leading-tight transition-colors ${
                      on ? "border-neutral-800 bg-neutral-800 text-neutral-50"
                        : "border-neutral-200 text-neutral-500 hover:border-neutral-400"
                    }`}>
                    <span className="text-base font-bold">{iv.label}</span>
                    <span className={`text-xs ${on ? "text-neutral-300" : "text-neutral-400"}`}>
                      {spellInterval(name, iv.semis, iv.steps)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {chords && scale && (
            <section id="chords" aria-labelledby="prog-h" className="scroll-mt-16 space-y-4 rounded-2xl border border-neutral-200 bg-white p-3 sm:p-4">
              <div className="text-center">
                <h2 id="prog-h" className="text-lg font-bold text-neutral-900">Progression</h2>
                <p className="text-xs text-neutral-500">
                  Tap a chord to hear it and put it in the highlighted bar. Tap a bar to choose where the next chord goes. Play runs the bars on a loop.
                </p>
              </div>
              {/* Which kind of chord the row offers. */}
              <div className="flex justify-center gap-1" role="group" aria-label="chord type">
                {KINDS.map((k) => (
                  <button key={k.kind} onClick={() => setKind(k.kind)} aria-pressed={kind === k.kind}
                    className={`rounded-full px-3 py-1 text-sm transition-colors ${
                      kind === k.kind ? "bg-neutral-800 text-neutral-50" : "text-neutral-500 hover:text-neutral-800"
                    }`}>
                    {k.label}
                  </button>
                ))}
              </div>

              {/* The chords this scale builds, coloured by the mood each carries. */}
              <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                {chords.map((c, i) => {
                  if (!c) {
                    // This kind doesn't fit on this degree in this mode.
                    return (
                      <div key={i} aria-hidden
                        className="flex items-center justify-center rounded-xl border border-dashed border-neutral-200 py-2 text-neutral-300">
                        –
                      </div>
                    );
                  }
                  const ref: ChordRef = { degree: c.degree, kind: c.kind };
                  return (
                    <button key={i} onClick={() => tapChord(ref)}
                      aria-label={`${c.numeral} ${c.name}`}
                      style={{ background: MOOD_FILL[c.mood] }}
                      className={`flex w-full flex-col items-center rounded-xl py-2 leading-tight text-neutral-950 transition-shadow ${
                        chord && chord.degree === c.degree && chord.kind === c.kind && !chord.alt
                          ? "ring-2 ring-neutral-900 ring-offset-2 ring-offset-white" : ""
                      }`}>
                      <span className="text-sm font-bold sm:text-lg">{c.numeral}</span>
                      <span className="text-xs text-neutral-800">{c.name}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap justify-center gap-x-5 gap-y-1 text-xs text-neutral-500">
                {(Object.keys(MOOD_FILL) as Mood[]).map((m) => (
                  <span key={m} className="flex items-center gap-1.5">
                    <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: MOOD_FILL[m] }} />
                    {m}
                  </span>
                ))}
                <span className="flex items-center gap-1.5">
                  <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-neutral-900" />
                  tonic
                </span>
              </div>

              {/* Why the chord in focus feels the way it does. */}
              <p className="min-h-5 text-center text-sm text-neutral-600">
                {chord && (
                  <>
                    <span className="font-bold text-neutral-900">{chord.numeral}</span> {chord.why}
                  </>
                )}
              </p>

              {/* Progressions to start from in this mode, its vamp first. */}
              {presets.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <span className="text-xs text-neutral-500">Start from:</span>
                  {presets.map((p, i) => (
                    <button key={i} onClick={() => loadPreset(p.bars)}
                      className="rounded-full border border-neutral-200 px-3 py-1 text-sm text-neutral-600 hover:border-neutral-400">
                      {p.name ?? p.bars.map((b) => b.map((ref) => chordOf(ref).numeral).join("·")).join(" – ")}
                    </button>
                  ))}
                </div>
              )}

              <ProgressionStrip
                bars={bars}
                chordOf={(bar, h) => chordOf(bar[h])}
                target={target}
                playing={playing}
                canAdd={bars.length < MAX_BARS}
                onPick={pickBar}
                onEmpty={emptyBar}
                onAddBar={addBar}
                onRemoveBar={removeBar}
                onClear={clearStrip}
              />

              {/* The bar on show, turned into another chord on the same root: E7 where the key has Em. */}
              {editRef && name && (
                <div className="flex flex-wrap items-center justify-center gap-1.5 text-sm">
                  <span className="text-xs text-neutral-500">Bar {stillBar + 1} as:</span>
                  {variantsOf(name, scale, editRef.degree).filter((c) => SHAPES_OFFERED.includes(c.alt!)).map((c) => {
                    const on = chordOf(editRef).name === c.name;
                    const inKeyChord = c.tones.every((x) => scale.includes(x));
                    return (
                      <button key={c.alt} onClick={() => reshape(stillBar, { degree: c.degree, kind: c.kind, alt: c.alt })} aria-pressed={on}
                        className={`rounded-full border px-3 py-1 ${on ? "border-neutral-800 bg-neutral-800 text-neutral-50"
                          : `${inKeyChord ? "" : "border-dashed"} border-neutral-300 text-neutral-600 hover:border-neutral-500`}`}>
                        {c.name}
                      </button>
                    );
                  })}
                  <span className="text-xs text-neutral-400">dashed: outside the key</span>
                </div>
              )}

              <ChordShapes chords={gripRow} current={chord?.name ?? null} fillFor={gripFill}
                onPick={(n, pick) => {
                  setGrips({ ...grips, [n]: pick });
                  const g = gripRow.find((x) => x.chord.name === n)?.shapes[pick]?.grip;
                  if (g && !running) strum(g.flatMap((f, s) => (f < 0 ? [] : [midiAt(s, f)])), audioCtx().currentTime);
                }} />

              <Strumming pattern={pattern} setPattern={setPattern} chordsOn={chordsOn} setChordsOn={setChordsOn}
                clock={player.clock} live={running} />
              {clickRow}
            </section>
          )}

          {/* What the app plays over the progression, drawn on the neck above. */}
          {practiceCtx && <Practice ctx={practiceCtx} sel={sel} setSel={setSel} />}
        </div>
      )}

      {/* Dexterity drills from the key, the mode and the position, as tab against the click. */}
      {note && name && (
        <div id="practice" className="w-full scroll-mt-16">
          <Drills
            keyPc={noteIndex(note)}
            title={`${name} ${solo?.label ?? (whole && mode ? mode.name : shown.length ? "· your notes" : "· root only")}`}
            scale={[0, ...shown]}
            lo={lo}
            span={span}
            fillFor={gripFill}
            degreeOf={(pc) => {
              const iv = (pc - noteIndex(note) + 12) % 12;
              return iv === 0 ? "1" : spelled(iv, inKey).label;
            }}
            bpm={bpm}
            setBpm={setBpm}
            swing={swing}
            clickMode={clickMode}
            clickRow={clickRow}
            settings={drill}
            setSettings={setDrill}
            stopRef={drillStop}
            onStart={() => { if (running) stop(); }}
          />
        </div>
      )}

      {/* While the click runs, the band at the foot of the screen carries the
          pulse, the chord in your hands, the one coming, and the tempo. */}
      {running && (
        <NowBar
          beats={4}
          beat={beat && !beat.silent ? beat.sub : null}
          countIn={!beat || beat.countIn ? COUNT_OFF - (beat?.sub ?? 0) : null}
          now={beat?.silent ? { big: "keep going", sub: "you hold the time" } : chord
            ? { big: chord.numeral, sub: beat?.yours ? `${chord.name} · your turn` : chord.name, color: MOOD_FILL[chord.mood] }
            : { big: name ?? "", sub: mode?.name ?? phrase?.name ?? "" }}
          next={comingUp && !beat?.silent
            ? { big: comingUp.numeral, sub: comingUp.name, color: MOOD_FILL[comingUp.mood], in: beatsLeft }
            : null}
          where={chordBars.length > 1 ? `bar ${showIdx + 1} of ${chordBars.length}` : null}
          bpm={bpm}
          setBpm={setBpm}
          onStop={stop}
        />
      )}
    </>
  );
}

/** The first empty bar after `from`, wrapping round; null when every bar is full. */
function nextEmpty(bars: Bar[], from: number): number | null {
  for (let k = 1; k <= bars.length; k++) {
    const i = (((from + k) % bars.length) + bars.length) % bars.length;
    if (!bars[i].length) return i;
  }
  return null;
}

/** A row of choices, one picked. */
function Choice({ label, options, value, onPick }: {
  label: string; options: { value: string; label: string }[]; value: string; onPick: (v: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-1 text-sm" role="group" aria-label={label}>
      <span className="mr-1 text-xs font-bold tracking-wide text-neutral-500 uppercase">{label}</span>
      {options.map((o) => (
        <button key={o.value} onClick={() => onPick(o.value)} aria-pressed={value === o.value}
          className={`rounded-full px-3 py-1 transition-colors ${
            value === o.value ? "bg-neutral-800 text-neutral-50" : "text-neutral-500 hover:text-neutral-800"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * The notes being played, each coloured by its mood in the key; the tonic is
 * always black. With a chord in play its notes keep their full colour over
 * the paled rest, its root ringed.
 *
 * Every number on the neck counts from the same place: the chord playing, or
 * the key. `extra` are the key's notes left out of a pentatonic, shown very
 * faint so you can see what the mode would add. While a phrase is showing the
 * neck steps back so the phrase leads.
 */
function neckDots({ key, keyName, shown, extra, homeTones, chord, lookedPc, quiet, frames, byChord, formula }: {
  key: NoteName; keyName: string; shown: number[]; extra: number[]; homeTones: number[]; chord: DiatonicChord | null;
  lookedPc: number | null; quiet: boolean; frames: { lo: number; span: number }[]; byChord: boolean;
  formula: { tones: { semis: number; label: string }[] } | null;
}): FbNote[] {
  const all = [...shown, ...extra];
  const on = all.map((s) => spelled(s, all));
  const semis = [0, ...on.map((iv) => iv.semis)];
  const labels = [keyName, ...on.map((iv) => iv.label)];
  const inside = (f: number) => frames.some((b) => (f >= b.lo && f < b.lo + b.span) || (f === 0 && b.lo <= 1));
  return fretNotesFor(key, semis, labels, MAX_FRET).map((n) => {
    const iv = (n.pc - noteIndex(key) + 12) % 12;
    const mood = noteMood(iv, homeTones);
    const here = inside(n.fret);
    const ofChord = byChord && chord ? (iv - chord.semis + 12) % 12 : null;
    const label = ofChord !== null
      ? formula?.tones.find((t) => t.semis === ofChord)?.label ?? AROUND[ofChord]
      : n.degree;
    // Every copy of the note being looked at is ringed: that's the map.
    const base = { string: n.string, fret: n.fret, label, halo: n.pc === lookedPc };
    if (extra.includes(iv)) return { ...base, fill: MOOD_TINT[mood], fade: chord?.tones.includes(iv) && here ? 0.6 : 0.3 };
    const tone = !!chord && chord.tones.includes(iv);
    const fade = quiet ? (here ? (tone ? 0.75 : 0.5) : 0.32) : here ? 1 : 0.6;
    if (iv === 0) return { ...base, fill: INK, fade, ring: tone ? MOOD_FILL.home : undefined };
    if (!chord) return { ...base, fill: MOOD_FILL[mood], fade };
    if (!tone) return { ...base, fill: MOOD_TINT[mood], fade };
    return { ...base, fill: MOOD_FILL[mood], fade, ring: iv === chord.semis ? INK : undefined };
  });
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

/**
 * The story of the note looked at: what it is in the key, how it feels, its
 * job in the chord, and where else it lives on the neck. It sits in the page
 * under the neck, so it never covers anything; a clicked note stays until
 * closed.
 */
function NotePanel({ tip, pinned, onClose }: {
  tip: ReturnType<typeof fretTip> | null;
  pinned: boolean;
  onClose: () => void;
}) {
  return (
    <div aria-live="polite" className="mx-auto min-h-24 max-w-2xl rounded-2xl border border-neutral-200 bg-white px-4 py-3 text-sm">
      {tip ? (
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 font-bold text-neutral-900">
              <span aria-hidden className="h-2.5 w-2.5 rounded-full"
                style={{ background: tip.mood === "outside" ? "#a8a29e" : MOOD_FILL[tip.mood] }} />
              {tip.title}
            </p>
            <ul className="mt-1 space-y-0.5 text-neutral-600">
              {tip.lines.map((l, i) => <li key={i}>{l}</li>)}
            </ul>
          </div>
          {pinned && (
            <button onClick={onClose} aria-label="close note"
              className="h-8 w-8 shrink-0 rounded-full border border-neutral-200 text-neutral-500 hover:text-neutral-900">✕</button>
          )}
        </div>
      ) : (
        <p className="text-neutral-400">Hover or tap a note on the neck: its role in the key and the chord, and every place it lives.</p>
      )}
    </div>
  );
}
