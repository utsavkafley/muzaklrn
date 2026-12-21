"use client";

import { useEffect, useRef, useState } from "react";
import { lastWeek, loadLog, logDay, nowMs } from "@/lib/log";

export type RoutineStep = "drill" | "rhythm" | "connect" | "improvise";

const STEPS: { id: RoutineStep; name: string; minutes: number; how: string }[] = [
  { id: "drill", name: "Hands", minutes: 3, how: "Run the scale slowly. Tap “clean” only when every note was even, and the tempo goes up by 5." },
  { id: "rhythm", name: "Rhythm", minutes: 4, how: "The app's chords are muted: you strum. The click is only on 2 and 4, so you supply 1 and 3." },
  { id: "connect", name: "Connect", minutes: 4, how: "Slide between two boxes, then answer in the bars left for you. Change position halfway through." },
  { id: "improvise", name: "Improvise", minutes: 4, how: "Backing only. Stick to the limit written under the sheet, even when it feels too small." },
];

interface Props {
  /** Set the page up for a step. */
  onSetup: (step: RoutineStep) => void;
  /** Time's up: stop whatever is playing. */
  onDone: () => void;
  /** The page's heading and views, on show until a step is under way. */
  children: React.ReactNode;
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Fifteen minutes, in order: each step sets the page up and counts itself down. */
export default function Routine({ onSetup, onDone, children }: Props) {
  const [step, setStep] = useState<number | null>(null);
  const [left, setLeft] = useState(0);
  const [finished, setFinished] = useState(false);
  const [week, setWeek] = useState(() => lastWeek(loadLog()));
  const until = useRef(0);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  const go = (i: number) => {
    setStep(i);
    setFinished(false);
    setLeft(STEPS[i].minutes * 60);
    until.current = nowMs() + STEPS[i].minutes * 60000;
    onSetup(STEPS[i].id);
  };

  useEffect(() => {
    if (step === null) return;
    const t = setInterval(() => {
      const s = Math.max(0, Math.ceil((until.current - nowMs()) / 1000));
      setLeft(s);
      if (s > 0) return;
      clearInterval(t);
      done.current();
      setWeek(lastWeek(logDay()));
    }, 250);
    return () => clearInterval(t);
  }, [step]);

  const quit = () => {
    onDone();
    setStep(null);
  };
  const next = () => {
    if (step === null) return;
    if (step + 1 < STEPS.length) return go(step + 1);
    setWeek(lastWeek(logDay()));
    setFinished(true);
    quit();
  };

  if (step === null) {
    return (
      <header className="flex w-full items-center gap-4">
        {children}
        <button onClick={() => go(0)} className="ml-auto rounded-full px-3 py-1.5 text-sm text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
          title={`${STEPS.map((s) => `${s.name} ${s.minutes} min`).join(", ")}, in the key you've picked. Practised ${week} of the last 7 days.`}>
          {finished ? "Done for today" : <><span className="hidden sm:inline">Today&apos;s </span>15 min</>}
          {week > 0 && <span className="ml-1.5 text-neutral-400 tabular-nums">{week}/7</span>}
        </button>
      </header>
    );
  }

  const now = STEPS[step];
  return (
    <section aria-label="today's practice"
      className="sticky top-0 z-30 -mx-4 flex w-[calc(100%+2rem)] flex-wrap items-center gap-x-4 gap-y-1 bg-neutral-50 px-4 py-2">
      <span className="text-2xl font-bold text-neutral-900 tabular-nums" role="timer">{clock(left)}</span>
      <b className="text-sm text-neutral-900">{now.name} <span className="font-normal text-neutral-400">{step + 1}/{STEPS.length}</span></b>
      <p className="order-last w-full text-sm text-neutral-500 lg:order-none lg:w-auto lg:flex-1">
        {left > 0 ? now.how : "Time. Shake your hands out, then carry on."}
      </p>
      <div className="ml-auto flex gap-1">
        <button onClick={quit} className="h-9 rounded-full px-3 text-sm text-neutral-500 hover:text-neutral-900">Quit</button>
        <button onClick={next} className="h-9 rounded-full bg-neutral-900 px-4 text-sm text-white hover:bg-neutral-700">
          {step + 1 < STEPS.length ? "Next" : "Finish"}
        </button>
      </div>
    </section>
  );
}
