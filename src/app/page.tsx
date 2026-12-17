"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import BeatLine from "@/components/BeatLine";
import Fretboard, { FbNote, FretGeo } from "@/components/Fretboard";
import ProgressionStrip from "@/components/ProgressionStrip";
import RiffLayer from "@/components/RiffLayer";
import { HandFrame, HandTint } from "@/components/HandWindow";
import { Metronome, Voice, audioCtx, click, pluck, sticks } from "@/lib/audio";
import { MODES } from "@/lib/modes";
import { NoteName, fretNotesFor, noteIndex, parseNote, pitchAt, spellInterval, spellNote } from "@/lib/theory";
import {
  ChordKind, ChordRef, DiatonicChord, INTERVALS, KINDS, MOOD_FILL, MOOD_TINT, Mood,
  buildOrTriad, diatonicChords, noteMood, scaleOf, spelled, voicing,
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
import { STEPS } from "@/components/practice/steps";
import { Phrase, PracticeCtx } from "@/components/practice/types";
import { homeFret } from "@/lib/shapes";
import { SPAN, windowFrets } from "@/lib/lines";
import { formulaOf } from "@/lib/compass";
import { DrillSettings } from "@/lib/drills";
import { loadSession, saveSession } from "@/lib/session";

const MAX_FRET = 15;
const COUNT_OFF = 4;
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

/** Strum a chord low to high, returning every voice so a stop can cut it. */
function strum(midis: number[], when: number, vol = 0.24): Voice[] {
  return midis.map((m, i) => pluck(m, when + i * 0.014, 1.6, vol * (1 - i * 0.06)));
}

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
          Pick a key and a mode, choose a position on the neck, press play to hear it in time, then drill it as tab.
        </p>
      </header>
      {client ? <App /> : <p className="text-sm text-neutral-400">Loading…</p>}
    </div>
  );
}

function App() {
  const [initial] = useState(loadSession);
  const [text, setText] = useState(() => asKey(initial.key) ?? "C");
  const note = parseNote(text);
  const name = spellNote(text);
  /** Intervals switched on, in semitones. They stay on as the root changes. */
  const [shown, setShown] = useState<number[]>(initial.shown);
  const toggle = (semis: number) =>
    setShown((s) => (s.includes(semis) ? s.filter((x) => x !== semis) : [...s, semis]));
  // A mode is just a set of intervals, so which one is selected is read off
  // the chips rather than stored: edit a chip and you have left the mode.
  const mode = MODES.find((m) => sameSet(m.intervals.slice(1), shown)) ?? null;
  const scale = useMemo(() => scaleOf(shown), [shown]);

  /** Which kind of chord the chord row offers: triads, sevenths, sus. */
  const [kind, setKind] = useState<ChordKind>(initial.kind);
  const chords = useMemo(() => (name ? diatonicChords(name, shown, kind) : null), [name, shown, kind]);
  const chordOf = (ref: ChordRef) => buildOrTriad(name!, scale!, ref);

  /** The chord tones panel's options. */
  const [sel, setSel] = useState<unknown>(initial.sel ?? STEPS[0].initial);
  const [drill, setDrill] = useState<DrillSettings>(initial.drill);

  // ---- the position: five frets, picked from buttons ----
  /** The fret the position was set to, or null for the key's home position. */
  const [loPick, setLoPick] = useState<number | null>(initial.lo);
  const keyPcs = note ? [0, ...shown].map((s) => (noteIndex(note) + s) % 12) : [];
  // One position starts on each scale note of the low E string, nut to fret 11.
  const positions = Array.from({ length: MAX_FRET + 2 - SPAN }, (_, f) => f).filter((f) => keyPcs.includes(pitchAt(0, f)));
  const homeLo = note ? homeFret(noteIndex(note)) - 1 : 0;
  const nearest = (want: number) => positions.length
    ? positions.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a))
    : Math.max(0, Math.min(MAX_FRET + 1 - SPAN, want));
  const lo = nearest(loPick ?? homeLo);
  const home = nearest(homeLo);
  const span = SPAN;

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

  const audition = (ref: ChordRef) => {
    if (!note || !scale) return;
    strum(voicing(note, chordOf(ref)), audioCtx().currentTime);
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

  const presets = mode ? presetsFor(mode.id) : [];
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

  // Everything above is the session: kept so a reload comes back to it.
  useEffect(() => {
    saveSession({ key: text, shown, kind, bars, bpm, lo: loPick, sel, drill });
  }, [text, shown, kind, bars, bpm, loPick, sel, drill]);

  const [running, setRunning] = useState(false);
  /** The beat sounding now (0-3), whether it is still the count-in, and which bar and half of it is playing (bar -1 for none). */
  const [beat, setBeat] = useState<{ sub: number; countIn: boolean; bar: number; half: number } | null>(null);

  const met = useRef<Metronome | null>(null);
  const voices = useRef<Voice[]>([]);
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
          halves: b.map((ref) => voicing(note, buildOrTriad(name, scale, ref))),
          chord: buildOrTriad(name, scale, b[0]),
        }]
        : []))
      : [];
    // A different progression starts from its top.
    resumeAt.current = 0;
  }, [note, name, scale, bars]);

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
    m.beatsPerBar = 4;
    m.subsPerBeat = 1;
    // Every start counts in with sticks for a bar, then the click takes over
    // on the next downbeat, with the progression strummed under it: a whole
    // bar's chord on beat 1, or a split bar's two chords on beats 1 and 3.
    m.onTick = (t) => {
      const countIn = t.count < COUNT_OFF;
      voices.current.push(countIn ? sticks(t.when) : click(t.when, t.sub === 0));
      let bar = -1, half = 0;
      const p = prog.current;
      const ph = phraseNow.current;
      const barNum = Math.floor((t.count - COUNT_OFF) / 4);
      const idx = p.length ? (barNum + resumeAt.current) % p.length : 0;
      const b = !countIn && p.length ? p[idx] : null;
      if (b && t.sub === 0) atBar.current = idx;
      if (b) {
        bar = b.bar;
        half = b.halves.length === 2 && t.sub >= 2 ? 1 : 0;
        if (t.sub === 0 || (t.sub === 2 && b.halves.length === 2)) {
          // Chords sit back when a phrase is out front.
          voices.current.push(...strum(b.halves[half], t.when, ph ? 0.12 : 0.24));
        }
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
        player.bar({ start: t.when, secPerEighth: 60 / m.bpm / 2, countIn, yours: false, part }, !countIn && ph ? notes : null);
      }
      if (voices.current.length > 96) voices.current = voices.current.slice(-96);
      // Ticks are scheduled ahead; move the display when the sound lands.
      const beatNow = { sub: t.sub, countIn, bar, half };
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
    if (met.current) met.current.bpm = bpm;
  }, [bpm]);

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
  // A note clicked stays explained (until closed); otherwise the note under the pointer is.
  const [hover, setHover] = useState<{ string: number; fret: number } | null>(null);
  const [pinned, setPinned] = useState<{ string: number; fret: number } | null>(null);
  const looked = pinned ?? hover;
  const lookedPc = looked ? pitchAt(looked.string, looked.fret) : null;
  const tip = looked && note && name
    ? fretTip(looked.string, looked.fret, { keyPc: noteIndex(note), keyName: name, shown, homeTones, chord, maxFret: MAX_FRET })
    : null;
  const pin = (n: FbNote) =>
    setPinned((p) => (p && p.string === n.string && p.fret === n.fret ? null : { string: n.string, fret: n.fret }));

  /** A phrase note the key doesn't hold (a blue note) gets its interval as a label. */
  const outsideLabel = (string: number, fret: number) => {
    if (!note) return null;
    const iv = (pitchAt(string, fret) - noteIndex(note) + 12) % 12;
    if (iv === 0 || shown.includes(iv)) return null;
    return INTERVALS.find((x) => x.semis === iv)!.label.replace("♭5", "♯4");
  };

  /** Play a phrase once, now, without the metronome — unless it is already running. */
  const preview = (p: Phrase | null) => {
    if (!running && p) player.preview(p, bpm);
  };

  // What the chord tones panel sees of the page.
  const showIdx = shownBar >= 0 ? bars.slice(0, shownBar).filter((b) => b.length).length : 0;
  const practiceCtx: PracticeCtx | null = note && name && scale && chords
    ? {
      note, name, keyPc: noteIndex(note), scale, shown, mode, kind, chordOf, focus: chord,
      progression: bars.filter((b) => b.length).map((b) => b.map(chordOf)),
      bar: showIdx, lo, span, fillFor: gripFill, preview, spot: () => {}, hovered: hover,
    }
    : null;
  const phrase = practiceCtx ? STEPS[0].phrase(practiceCtx, sel) : null;
  const phraseNotes = phrase ? phrase.notesFor(chord, showIdx) : [];
  const targets = phrase?.targetAfter?.(showIdx) ?? [];
  const phraseBars = barsOf(phraseNotes);
  const hitsByPart = Array.from({ length: phraseBars }, (_, k) =>
    phraseNotes.filter((x) => x.at >= k * 8 && x.at < k * 8 + 8).map((x) => x.at - k * 8));
  const box = practiceCtx ? { lo, span } : null;
  const dots: FbNote[] = note && name
    ? neckDots(note, name, shown, homeTones, chord, lookedPc, !!phrase, box, chord && scale ? formulaOf(chord, scale, "chord") : null)
    : [];
  // The chord after the bar on show, and where its notes sit in the position:
  // drawn dashed, so you can see what stays, what moves, and where to go.
  const chordBars = practiceCtx?.progression ?? [];
  const nextUp = phrase && chordBars.length > 1 && shownBar >= 0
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
  }, [phrase]);

  const overlay = practiceCtx
    ? (geo: FretGeo) => (
      <>
        <HandFrame geo={geo} lo={lo} span={span} />
        {phrase && (
          <RiffLayer geo={geo} notes={phraseNotes} lands={phrase.lands} events={player.events}
            live={running || player.previewing} colorOf={gripFill} outside={outsideLabel}
            numbered={phrase.numbered !== false} targets={targets} compass={phrase.compassFor?.(showIdx)}
            next={nextChord} spotlight={null} />
        )}
      </>
    )
    : undefined;
  const underlay = practiceCtx ? (geo: FretGeo) => <HandTint geo={geo} lo={lo} span={span} /> : undefined;

  const selectCls = "rounded-lg border border-neutral-300 bg-white px-3 py-2 text-base font-bold text-neutral-900 focus:border-amber-500";

  return (
    <>
      {/* The mood of the bar playing, across the top of the page. */}
      <div aria-hidden className="fixed inset-x-0 top-0 h-1.5 transition-colors duration-300"
        style={{ background: mood ? MOOD_FILL[mood] : "transparent" }} />

      <section aria-label="key, mode, position and tempo" className="w-full space-y-4">
        <div className="flex flex-wrap items-end justify-center gap-x-5 gap-y-3">
          <label className="flex flex-col gap-1 text-xs font-bold tracking-wide text-neutral-500 uppercase">
            Key
            <select value={text} onChange={(e) => { setText(e.target.value); setLoPick(null); setPinned(null); }} className={selectCls}>
              {KEYS.map((k) => <option key={k} value={k}>{spellNote(k)}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold tracking-wide text-neutral-500 uppercase">
            Mode
            <select value={mode?.id ?? "custom"} className={selectCls}
              onChange={(e) => {
                const m = MODES.find((x) => x.id === e.target.value);
                if (m) setShown(m.intervals.slice(1));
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
          <p className="mx-auto max-w-2xl text-center text-sm text-neutral-600">
            <b className="text-neutral-900">{name} {mode.name}</b>: {mode.vibe}{" "}
            <span className="text-neutral-500">Its sound: the <b>{mode.character}</b>.</span>
          </p>
        )}

        {/* The position: one per scale note on the low E string. */}
        {note && (
          <div className="flex flex-wrap items-center justify-center gap-1.5" role="group" aria-label="position on the neck">
            <span className="mr-1 text-xs font-bold tracking-wide text-neutral-500 uppercase">Position</span>
            {positions.map((f) => (
              <button key={f} onClick={() => setLoPick(f)} aria-pressed={f === lo}
                className={`rounded-full px-3 py-1 text-sm tabular-nums transition-colors ${
                  f === lo ? "bg-neutral-800 text-neutral-50" : "border border-neutral-200 text-neutral-600 hover:border-neutral-400"}`}>
                frets {f}–{f + span - 1}{f === home ? " · home" : ""}
              </button>
            ))}
          </div>
        )}

        <div className="flex justify-center">
          <BeatLine clock={player.clock} live={running || player.previewing} steps={phrase ? 8 : 4} hits={phrase ? hitsByPart : []} />
        </div>
      </section>

      {note && name && (
        <div className="w-full space-y-3">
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
            <p className="text-center text-xs text-neutral-500">Notes in the scale — tap one to leave it out or add it.</p>
            <div className="flex flex-wrap justify-center gap-2">
              {INTERVALS.map(({ semis }) => {
                const iv = spelled(semis, shown);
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
            <section aria-labelledby="prog-h" className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-3 sm:p-4">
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
                    <button key={i} onClick={() => loadPreset(p)}
                      className="rounded-full border border-neutral-200 px-3 py-1 text-sm text-neutral-600 hover:border-neutral-400">
                      {p.map((b) => b.map((ref) => chordOf(ref).numeral).join("·")).join(" – ")}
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
            </section>
          )}

          {/* Chord tones over the progression, drawn on the neck above. */}
          {practiceCtx && <Practice ctx={practiceCtx} sel={sel} setSel={setSel} />}
        </div>
      )}

      {/* Dexterity drills from the key, the mode and the position, as tab against the click. */}
      {note && name && (
        <div id="practice" className="w-full">
          <Drills
            keyPc={noteIndex(note)}
            title={`${name} ${mode?.name ?? (shown.length ? "· your notes" : "· root only")}`}
            scale={[0, ...shown]}
            lo={lo}
            span={span}
            fillFor={gripFill}
            degreeOf={(pc) => {
              const iv = (pc - noteIndex(note) + 12) % 12;
              return iv === 0 ? "1" : spelled(iv, shown).label;
            }}
            bpm={bpm}
            setBpm={setBpm}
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
          beat={beat ? beat.sub : null}
          countIn={!beat || beat.countIn ? COUNT_OFF - (beat?.sub ?? 0) : null}
          now={chord
            ? { big: chord.numeral, sub: chord.name, color: MOOD_FILL[chord.mood] }
            : { big: name ?? "", sub: mode?.name ?? phrase?.name ?? "" }}
          next={comingUp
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

/**
 * The key's root and every interval switched on, each coloured by its own
 * mood. With a chord in play the chord's notes keep their full colour over
 * the paled key, its root ringed. The tonic is always a black circle.
 *
 * Inside the position the notes are counted from the chord instead of the
 * key, so the arpeggio reads straight off the board. Outside it the key keeps
 * its own numbers. While the chord tones are showing, the neck steps back:
 * everything stays named, but faint, so the chord's own notes lead.
 */
function neckDots(
  key: NoteName, keyName: string, shown: number[], homeTones: number[], chord: DiatonicChord | null,
  lookedPc: number | null, quiet: boolean, box: { lo: number; span: number } | null,
  formula: { tones: { semis: number; label: string }[] } | null,
): FbNote[] {
  const on = shown.map((s) => spelled(s, shown));
  const semis = [0, ...on.map((iv) => iv.semis)];
  const labels = [keyName, ...on.map((iv) => iv.label)];
  const inBox = (f: number) => !!box && ((f >= box.lo && f < box.lo + box.span) || (f === 0 && box.lo <= 1));
  return fretNotesFor(key, semis, labels, MAX_FRET).map((n) => {
    const iv = (n.pc - noteIndex(key) + 12) % 12;
    const mood = noteMood(iv, homeTones);
    const inside = inBox(n.fret);
    const ofChord = chord ? (iv - chord.semis + 12) % 12 : null;
    const label = inside && ofChord !== null
      ? formula?.tones.find((t) => t.semis === ofChord)?.label ?? AROUND[ofChord]
      : n.degree;
    // Every copy of the note being looked at is ringed: that's the map.
    const base = { string: n.string, fret: n.fret, label, halo: n.pc === lookedPc };
    const tone = !!chord && chord.tones.includes(iv);
    const fade = quiet ? (inside ? (tone ? 0.75 : 0.45) : 0.32) : inside || !box ? 1 : 0.6;
    if (iv === 0) {
      return { ...base, fill: INK, fade, ring: chord?.tones.includes(0) ? MOOD_FILL.home : undefined };
    }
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
