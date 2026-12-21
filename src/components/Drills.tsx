"use client";

import { RefObject, useEffect, useMemo, useRef, useState } from "react";
import Fretboard, { FbNote } from "./Fretboard";
import { HandFrame, HandTint } from "./HandWindow";
import NowBar from "./NowBar";
import { reveal } from "@/lib/reveal";
import { Metronome, SWING, Voice, audioCtx, click, fretNote, sticks } from "@/lib/audio";
import {
  Direction, Drill, DrillSettings, Layout, Picking, Sequence, accents, buildDrill, countAt, layoutsFor,
} from "@/lib/drills";
import { ClickMode, clickOn, silentBar } from "@/lib/groove";
import { loadLog, logClean } from "@/lib/log";
import { midiAt, pitchAt } from "@/lib/theory";

const INK = "#18181b";
const AMBER = "#f59e0b";

interface Props {
  keyPc: number;
  /** "A Dorian", or the key alone when no mode is picked. */
  title: string;
  /** Semitones above the key in play, the key itself included. */
  scale: number[];
  lo: number;
  span: number;
  fillFor: (string: number, fret: number) => string;
  /** A note's name in the key: its degree. */
  degreeOf: (pc: number) => string;
  /** The one tempo, shared with the page's metronome. */
  bpm: number;
  setBpm: (bpm: number) => void;
  swing: boolean;
  clickMode: ClickMode;
  /** The click's own controls, shared with the page. */
  clickRow: React.ReactNode;
  settings: DrillSettings;
  setSettings: (s: DrillSettings) => void;
  /** Set to this drill's stop, for the page to call when the progression starts: two clicks at once are noise. */
  stopRef: RefObject<(() => void) | null>;
  /** This one is starting: the page should stop its own. */
  onStart: () => void;
}

const LAYOUTS: { value: Layout; label: string; tip: string }[] = [
  { value: "window", label: "in the window", tip: "Every scale note in the frame, one position: the shape you already see on the neck." },
  { value: 2, label: "2 per string", tip: "Two per string: the pentatonic box itself, and a string crossing every other note." },
  { value: 3, label: "3 per string", tip: "Three per string: the same picking motion on every string — built for speed. It runs past the frame." },
  { value: 4, label: "4 per string", tip: "Four per string: long stretches and shifts, a workout for the fretting hand." },
];
const SEQUENCES: { value: Sequence; label: string }[] = [
  { value: "straight", label: "straight" },
  { value: "threes", label: "groups of 3" },
];
const DIRECTIONS: { value: Direction; label: string }[] = [
  { value: "up", label: "up" },
  { value: "down", label: "down" },
  { value: "updown", label: "up & down" },
];
const PICKINGS: { value: Picking; label: string; tip: string }[] = [
  { value: "alternate", label: "alternate", tip: "Strict down-up, even across strings: the steadiest time. Listen: downstrokes come out a little brighter and louder than upstrokes — make them match." },
  { value: "economy", label: "economy", tip: "Alternate on a string, then sweep onto the next in the direction the pick is already moving. Listen: two strokes the same way in a row at each string change — the sweep should sound as even as the rest." },
  { value: "legato", label: "legato", tip: "Pick the first note on each string; hammer on and pull off the rest. The fretting hand does the work. Listen: only the first note on a string has a pick attack — the rest are softer and rounder and run into each other, so hammer hard enough to keep them level." },
];
const RATES = [{ value: 1, label: "♩ quarters" }, { value: 2, label: "♫ eighths" }, { value: 3, label: "triplets" }, { value: 4, label: "sixteenths" }];

function Pills<T extends string | number>({ options, value, onPick }: {
  options: { value: T; label: string }[];
  value: T;
  onPick: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1 text-sm">
      {options.map((o) => (
        <button key={String(o.value)} onClick={() => onPick(o.value)} aria-pressed={value === o.value}
          className={`rounded-full px-3 py-1 transition-colors ${
            value === o.value ? "bg-neutral-800 text-neutral-50" : "text-neutral-500 hover:text-neutral-800"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
      <span className="w-20 shrink-0 text-xs font-bold tracking-wide text-neutral-400 uppercase">{label}</span>
      {children}
    </div>
  );
}

/**
 * The practice area: the key's notes in the hand window as a dexterity
 * drill — laid out across the strings, sequenced, picked a set way, in a
 * set meter — written as tab and played against its own click. Change any
 * setting and the tab is rewritten at once, even mid-loop.
 */
export default function Drills({ keyPc, title, scale, lo, span, fillFor, degreeOf, bpm, setBpm, swing, clickMode, clickRow, settings: asked, setSettings, stopRef, onStart }: Props) {
  const pcs = useMemo(() => scale.map((s) => (keyPc + s) % 12), [scale, keyPc]);
  // A layout that would skip notes or run off the neck here isn't offered; the choice is kept for where it fits.
  const layouts = useMemo(() => layoutsFor(pcs, lo, span), [pcs, lo, span]);
  const settings = useMemo(
    () => (layouts.includes(asked.layout) ? asked : { ...asked, layout: "window" as Layout }), [asked, layouts]);
  const set = (p: Partial<DrillSettings>) => {
    const next = { ...asked, ...p };
    setSettings(next);
    // A new note rate starts the count again.
    if (playing && p.subs) start(next);
  };
  const [sound, setSound] = useState(true);

  const drill = useMemo(() => buildDrill(pcs, lo, span, settings), [pcs, lo, span, settings]);

  // ---- the click ----
  const [playing, setPlaying] = useState(false);
  /** The note slot sounding now, and whether we're still counting in. */
  const [at, setAt] = useState<{ slot: number; countIn: boolean; silent: boolean } | null>(null);
  const [loops, setLoops] = useState(0);
  const met = useRef<Metronome | null>(null);
  const voices = useRef<Voice[]>([]);
  /** The note sounding on each string. */
  const ringing = useRef<Record<number, Voice>>({});
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  /** When each upcoming note sounds, on the audio clock: the tab's playhead runs on these. */
  const marks = useRef<Mark[]>([]);
  /** The tab and the neck above it, brought into view when the click starts. */
  const sheet = useRef<HTMLDivElement>(null);
  /** What the tick callback plays, kept current while it runs. */
  const now = useRef({ drill, settings, sound, clickMode });
  useEffect(() => {
    now.current = { drill, settings, sound, clickMode };
  }, [drill, settings, sound, clickMode]);

  const stop = () => {
    met.current?.stop();
    voices.current.forEach((v) => v.stop());
    voices.current = [];
    ringing.current = {};
    timers.current.forEach(clearTimeout);
    timers.current = [];
    marks.current = [];
    setPlaying(false);
    setAt(null);
  };

  const start = (s = settings) => {
    if (!drill.notes.length) return;
    onStart();
    if (!met.current) met.current = new Metronome();
    const m = met.current;
    m.stop();
    m.bpm = bpm;
    m.swing = swing ? SWING : 0;
    m.beatsPerBar = s.meter.beats;
    m.subsPerBeat = s.subs;
    setLoops(0);
    // A bar of sticks to count in, then the drill on a loop under the click.
    m.onTick = (t) => {
      const { drill: d, settings: s, sound: snd, clickMode: mode } = now.current;
      const countIn = t.count < d.perBar;
      const bar = Math.floor(t.count / d.perBar) - 1;
      const silent = !countIn && silentBar(mode, bar);
      const onBeat = t.sub % s.subs === 0;
      const beat = Math.floor(t.sub / s.subs);
      if (onBeat) {
        if (countIn) voices.current.push(sticks(t.when));
        else if (clickOn(mode, bar, beat)) voices.current.push(click(t.when, accents(s.meter).includes(beat), accents(s.meter).includes(beat) ? 1 : 0.7));
      }
      let slot = 0;
      if (!countIn && d.notes.length) {
        slot = (t.count - d.perBar) % d.notes.length;
        if (!silent) marks.current.push({ when: t.when, slot, gap: 60 / m.bpm / s.subs });
        if (marks.current.length > 32) marks.current = marks.current.slice(-32);
        const n = d.notes[slot];
        if (snd && n && !silent) {
          // One note a string, as under a fretting hand: a new one cuts the last.
          ringing.current[n.string]?.stop(t.when);
          const slurred = n.stroke === "h" || n.stroke === "p";
          const gap = 60 / m.bpm / s.subs;
          // Picked notes are short and separate; slurred ones ring on into the next.
          const v = fretNote(midiAt(n.string, n.fret), t.when, Math.min(slurred ? 1.2 : 0.6, gap * (slurred ? 3 : 1.6)),
            n.stroke, t.sub % s.subs === 0 && accents(s.meter).includes(beat));
          voices.current.push(v);
          ringing.current[n.string] = v;
        }
        if (slot === 0 && t.count > d.perBar) {
          timers.current.push(setTimeout(() => setLoops((x) => x + 1), Math.max(0, (t.when - audioCtx().currentTime) * 1000)));
        }
      }
      if (voices.current.length > 64) voices.current = voices.current.slice(-64);
      // Through the count-in the slot is the beat being counted off, so the
      // band can count down to the first note.
      const shown = { slot: countIn ? t.count : slot, countIn, silent };
      timers.current.push(setTimeout(() => setAt(shown), Math.max(0, (t.when - audioCtx().currentTime) * 1000)));
      if (timers.current.length > 48) timers.current = timers.current.slice(-48);
    };
    m.start();
    setPlaying(true);
    reveal(sheet.current);
  };

  // Tempo edits land at once; a new meter or note rate restarts the count.
  useEffect(() => {
    if (!met.current) return;
    met.current.bpm = bpm;
    met.current.swing = swing ? SWING : 0;
  }, [bpm, swing]);
  useEffect(() => {
    stopRef.current = stop;
  });
  useEffect(() => () => {
    met.current?.stop();
    voices.current.forEach((v) => v.stop());
    timers.current.forEach(clearTimeout);
  }, []);

  // ---- the neck: the drill's notes, the one sounding ringed ----
  const showing = playing && at && !at.countIn && !at.silent;
  const active = showing ? drill.notes[at.slot] : null;
  const played = drill.notes.filter((n) => n !== null);
  const maxFret = Math.max(15, ...played.map((n) => n.fret));
  const dots: FbNote[] = [];
  for (const n of played) {
    if (dots.some((d) => d.string === n.string && d.fret === n.fret)) continue;
    const pc = pitchAt(n.string, n.fret);
    dots.push({
      string: n.string, fret: n.fret, label: degreeOf(pc), fill: fillFor(n.string, n.fret),
      ring: active && active.string === n.string && active.fret === n.fret ? AMBER : undefined,
    });
  }
  const frets = played.map((n) => n.fret);
  // Your fastest clean tempo, for this scale, layout, sequence, picking and note rate, in any key.
  const drillId = [scale.join("."), settings.layout, settings.sequence, settings.direction, settings.picking, settings.subs].join("|");
  const [best, setBest] = useState(() => loadLog().clean);
  const clean = () => {
    setBest(logClean(drillId, bpm).clean);
    setBpm(bpm + 5);
  };
  const tips = [
    LAYOUTS.find((l) => l.value === settings.layout)?.tip,
    PICKINGS.find((p) => p.value === settings.picking)?.tip,
  ];

  return (
    <section aria-labelledby="drill-h" className="w-full scroll-mt-16 space-y-4 rounded-2xl border border-neutral-200 bg-white p-3 sm:p-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="drill-h" className="text-lg font-bold text-neutral-900">Drill it as tab</h2>
          <p className="text-sm text-neutral-500">
            {title} · {drill.notes.length
              ? <>frets {Math.min(...frets)}–{Math.max(...frets)} · {drill.cycle} notes, {drill.bars} bar{drill.bars > 1 ? "s" : ""} of 4/4 at {bpm} bpm{best[drillId] ? <> · <b className="text-neutral-900">best clean {best[drillId]}</b></> : null}</>
              : "no notes here — pick a mode, or another position"}
          </p>
        </div>
        <div className="flex items-end gap-2">
          <button onClick={playing ? stop : () => start()} disabled={!drill.notes.length} aria-pressed={playing}
            className={`h-11 rounded-full px-5 text-sm font-bold transition-colors disabled:opacity-30 ${
              playing ? "bg-amber-400 text-neutral-950" : "bg-neutral-800 text-neutral-50 hover:bg-neutral-700"}`}>
            {playing ? (at?.countIn ? "count in…" : "stop") : "play"}
          </button>
        </div>
      </header>

      <div className="space-y-2">
        <Row label="notes"><Pills options={LAYOUTS.filter((l) => layouts.includes(l.value))} value={settings.layout} onPick={(layout) => set({ layout })} /></Row>
        <Row label="sequence"><Pills options={SEQUENCES} value={settings.sequence} onPick={(sequence) => set({ sequence })} /></Row>
        <Row label="direction"><Pills options={DIRECTIONS} value={settings.direction} onPick={(direction) => set({ direction })} /></Row>
        <Row label="picking"><Pills options={PICKINGS} value={settings.picking} onPick={(picking) => set({ picking })} /></Row>
        <Row label="rhythm"><Pills options={RATES} value={settings.subs} onPick={(subs) => set({ subs })} /></Row>
        <Row label="sound">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-neutral-500">
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} className="accent-neutral-800" />
              hear the notes
            </label>
            {playing && loops > 0 && <span className="tabular-nums text-neutral-400">× {loops}</span>}
          </div>
        </Row>
      </div>

      {clickRow}

      <p className="text-xs leading-relaxed text-neutral-500">
        {tips.filter(Boolean).join(" ")} While it plays, press <b>clean</b> when a whole time round was even: it notes the tempo and adds 5.
      </p>

      {drill.notes.length > 0 && (
        <div ref={sheet} className="space-y-4">
          {/* On a phone the tab gets the whole width, a bar to a line; the neck is up the page. */}
          <div className="hidden space-y-4 sm:block">
            <Fretboard notes={dots} maxFret={maxFret} fit
              underlay={(geo) => <HandTint geo={geo} lo={lo} span={span} />}
              overlay={(geo) => <HandFrame geo={geo} lo={lo} span={span} />} />
            <Tab drill={drill} settings={settings} active={showing ? at.slot : null} marks={playing ? marks : null} width={1000} />
          </div>
          <div className="sm:hidden">
            <Tab drill={drill} settings={settings} active={showing ? at.slot : null} marks={playing ? marks : null} width={380} />
          </div>
        </div>
      )}

      {/* The same band the progression uses: the pulse, the count you're on,
          and the tempo — reachable from wherever you've scrolled to. */}
      {playing && at && (
        <NowBar
          beats={settings.meter.beats}
          beat={at.silent ? null : Math.floor((at.slot % drill.perBar) / settings.subs)}
          countIn={at.countIn ? settings.meter.beats - Math.floor(at.slot / settings.subs) : null}
          extra={
            <button onClick={clean} title="that was even: note the tempo and go up 5"
              className="h-9 rounded-full border border-neutral-300 px-3 text-sm text-neutral-700 hover:border-neutral-500">clean ✓</button>
          }
          now={at.silent ? { big: "keep going", sub: "you hold the time" } : {
            big: countAt(settings.meter, settings.subs, at.slot % drill.perBar),
            sub: `${title} · ${LAYOUTS.find((l) => l.value === settings.layout)?.label}`,
          }}
          next={null}
          where={`bar ${Math.floor(at.slot / drill.perBar) + 1} of ${drill.bars}${loops ? ` · × ${loops}` : ""}`}
          bpm={bpm}
          setBpm={setBpm}
          onStop={stop}
        />
      )}
    </section>
  );
}

/**
 * The drill as tab: six lines, high e on top, a fret number for each note,
 * the pick stroke over it (⊓ down, V up) or an arc for a hammer-on or
 * pull-off, and the count under each beat. The note sounding is lit.
 */
function Tab({ drill, settings, active, marks, width: W }: {
  width: number; drill: Drill; settings: DrillSettings; active: number | null; marks: RefObject<Mark[]> | null;
}) {
  const LEFT = 30, GAP = 13, TOP = 30, RH = 136;
  const { perBar } = drill;
  const perRow = Math.max(1, Math.min(4, Math.floor((W - LEFT) / (perBar * 44))));
  const rows = Math.ceil(drill.bars / perRow);
  const barW = (W - LEFT) / perRow;
  const slotW = (barW - 14) / perBar;
  const lineY = (s: number) => TOP + (5 - s) * GAP;
  const strong = accents(settings.meter).map((b) => b * settings.subs);
  const place = (i: number) => {
    const bar = Math.floor(i / perBar);
    const row = Math.floor(bar / perRow);
    return { row, x: LEFT + (bar % perRow) * barW + 10 + ((i % perBar) + 0.5) * slotW, y0: row * RH };
  };
  return (
    <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white">
      <svg viewBox={`0 0 ${W} ${rows * RH}`} width="100%" className="block">
        {Array.from({ length: rows }, (_, r) => {
          const y0 = r * RH;
          const barsHere = Math.min(perRow, drill.bars - r * perRow);
          const right = LEFT + barsHere * barW;
          return (
            <g key={r}>
              {Array.from({ length: 6 }, (_, s) => (
                <g key={s}>
                  <line x1={LEFT} x2={right} y1={y0 + lineY(s)} y2={y0 + lineY(s)} stroke="#d6d3d1" />
                  <text x={LEFT - 10} y={y0 + lineY(s) + 3.5} fontSize={10} textAnchor="middle" fill="#a8a29e">
                    {"EADGBe"[s]}
                  </text>
                </g>
              ))}
              {Array.from({ length: barsHere + 1 }, (_, b) => (
                <line key={b} x1={LEFT + b * barW} x2={LEFT + b * barW} y1={y0 + lineY(5)} y2={y0 + lineY(0)}
                  stroke={INK} strokeWidth={b === barsHere && r === rows - 1 ? 3 : 1} />
              ))}
            </g>
          );
        })}
        {drill.notes.map((n, i) => {
          const { x, y0 } = place(i);
          const slot = i % perBar;
          if (!n) {
            // The last note, still ringing.
            const last = drill.notes.findLast((k) => k !== null)!;
            const y = y0 + lineY(last.string);
            return <line key={i} x1={x - slotW + (i === drill.cycle && slot > 0 ? 12 : 0)} x2={x + slotW / 2} y1={y - 3} y2={y - 3} stroke="#57534e" strokeWidth={1.5} strokeDasharray="4 3" />;
          }
          const y = y0 + lineY(n.string);
          const on = active === i;
          const prev = drill.notes[i - 1];
          const legato = (n.stroke === "h" || n.stroke === "p") && prev && slot > 0;
          const px = x - slotW;
          return (
            <g key={i}>
              {on && <rect x={x - slotW / 2 + 1} y={y0 + 4} width={slotW - 2} height={RH - 12} rx={6} fill={AMBER} fillOpacity={0.18} />}
              {legato ? (
                <>
                  <path d={`M${px + 4} ${y0 + lineY(prev.string) - 8}Q${(px + x) / 2} ${y0 + lineY(Math.max(prev.string, n.string)) - 20} ${x - 4} ${y - 8}`}
                    fill="none" stroke={INK} strokeWidth={1.1} />
                  <text x={(px + x) / 2} y={y0 + 14} fontSize={10} fontWeight={700} textAnchor="middle" fill={INK}>{n.stroke}</text>
                </>
              ) : n.stroke === "h" || n.stroke === "p" ? (
                // Slurred over a barline: the letter alone.
                <text x={x} y={y0 + 14} fontSize={10} fontWeight={700} textAnchor="middle" fill={INK}>{n.stroke}</text>
              ) : (
                <path d={n.stroke === "D"
                  ? `M${x - 4.5} ${y0 + 16}V${y0 + 8}H${x + 4.5}V${y0 + 16}`
                  : `M${x - 4} ${y0 + 7}L${x} ${y0 + 16}L${x + 4} ${y0 + 7}`}
                  fill="none" stroke="#57534e" strokeWidth={n.stroke === "D" ? 2.2 : 1.6} strokeLinejoin="round" />
              )}
              <rect x={x - 9} y={y - 7.5} width={18} height={15} fill="#fff" />
              <text x={x} y={y + 4.5} fontSize={13} fontWeight={700} textAnchor="middle" fill={on ? "#b45309" : INK}>{n.fret}</text>
              <text x={x} y={y0 + lineY(0) + 22} fontSize={10} textAnchor="middle"
                fontWeight={strong.includes(slot) ? 700 : 400} fill={strong.includes(slot) ? INK : "#a8a29e"}>
                {countAt(settings.meter, settings.subs, slot)}
              </text>
            </g>
          );
        })}
        {marks && <Playhead marks={marks} place={place} count={drill.notes.length} slotW={slotW}
          top={lineY(5) - 10} bottom={lineY(0) + 10} />}
      </svg>
    </div>
  );
}

/** A note's sounding time on the audio clock, and how long until the next. */
interface Mark { when: number; slot: number; gap: number }

/**
 * A line across the staff that moves in time: on each note as it sounds, and
 * gliding to the next between them. Driven by animation frames off the audio
 * clock, so it never re-renders the tab.
 */
function Playhead({ marks, place, count, slotW, top, bottom }: {
  marks: RefObject<Mark[]>;
  place: (i: number) => { row: number; x: number; y0: number };
  count: number; slotW: number; top: number; bottom: number;
}) {
  const line = useRef<SVGLineElement>(null);
  useEffect(() => {
    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const el = line.current;
      if (!el) return;
      const t = audioCtx().currentTime;
      const ms = marks.current;
      let k = -1;
      for (let j = ms.length - 1; j >= 0; j--) if (ms[j].when <= t) { k = j; break; }
      // Still counting in: no line yet.
      if (k < 0 || ms[k].slot >= count) { el.style.visibility = "hidden"; return; }
      const m = ms[k];
      const nextWhen = ms[k + 1]?.when ?? m.when + m.gap;
      const f = Math.min(1, Math.max(0, (t - m.when) / Math.max(1e-3, nextWhen - m.when)));
      const a = place(m.slot);
      const nx = m.slot + 1 < count ? place(m.slot + 1) : null;
      // Glide to the next note on the same line of tab; at the end of a line or
      // the drill, run on a slot's width and jump.
      const x = nx && nx.row === a.row ? a.x + (nx.x - a.x) * f : a.x + slotW * f;
      el.setAttribute("x1", String(x));
      el.setAttribute("x2", String(x));
      el.setAttribute("y1", String(a.y0 + top));
      el.setAttribute("y2", String(a.y0 + bottom));
      el.style.visibility = "visible";
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [marks, place, count, slotW, top, bottom]);
  return <line ref={line} stroke={AMBER} strokeWidth={2.5} strokeLinecap="round" pointerEvents="none" style={{ visibility: "hidden" }} />;
}
