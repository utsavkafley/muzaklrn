"use client";

import { useEffect, useRef, useState } from "react";
import { lastWeek, loadLog, logDay, nowMs } from "@/lib/log";

export type RoutineStep = "drill" | "rhythm" | "connect" | "improvise";

const STEPS: { id: RoutineStep; name: string; minutes: number; how: string }[] = [
  { id: "drill", name: "Hands", minutes: 3, how: "Run the scale slowly. Tap “clean” only when every note was even, and the tempo goes up by 5." },
  { id: "rhythm", name: "Rhythm", minutes: 4, how: "The app's chords are muted: you strum. The click is only on 2 and 4, so you supply 1 and 3." },
  { id: "connect", name: "Connect", minutes: 4, how: "Slide between two boxes, then answer in the bars left for you. Change position halfway through." },
  { id: "improvise", name: "Improvise", minutes: 4, how: "Backing only. Stick to the limit written under “Play over it”, even when it feels too small." },
];

interface Props {
  /** Set the page up for a step. */
  onSetup: (step: RoutineStep) => void;
  /** Time's up: stop whatever is playing. */
  onDone: () => void;
  /** The section links: pinned to the top of the screen, together with the step under way. */
  nav: React.ReactNode;
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Fifteen minutes, in order: each step sets the page up and counts itself down. */
export default function Routine({ onSetup, onDone, nav }: Props) {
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

  // The pinned bar is taller with a step in it: jumps to a section stop lower.
  const active = step !== null;
  useEffect(() => {
    document.documentElement.style.scrollPaddingTop = active ? "7rem" : "";
    return () => {
      document.documentElement.style.scrollPaddingTop = "";
    };
  }, [active]);

  if (step === null) {
    return (
      <>
        <section aria-label="today's practice"
          className="flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white p-3 sm:p-4">
          <div>
            <h2 className="text-lg font-bold text-neutral-900">{finished ? "That's today done" : "Today's 15 minutes"}</h2>
            <p className="text-sm text-neutral-500">
              {`${STEPS.map((s) => `${s.name} ${s.minutes} min`).join(" · ")}. Uses the key you've picked.`}
              {week > 0 && ` Practised ${week} of the last 7 days.`}
            </p>
          </div>
          <button onClick={() => go(0)} className="h-11 rounded-full bg-neutral-800 px-5 text-sm text-neutral-50 hover:bg-neutral-700">
            {finished ? "go again" : "start"}
          </button>
        </section>
        <div className="sticky top-1.5 z-30 -my-3 rounded-full border border-neutral-200 bg-white/95 p-1 shadow-sm backdrop-blur-sm">{nav}</div>
      </>
    );
  }

  const now = STEPS[step];
  return (
    <section aria-label="today's practice"
      className="sticky top-1.5 z-30 w-full space-y-1 rounded-2xl border border-amber-300 bg-white/95 px-3 py-2 shadow-sm backdrop-blur-sm">
      <div className="flex items-center gap-3">
        <span className="text-2xl font-bold tabular-nums text-neutral-900" role="timer">{clock(left)}</span>
        <b className="text-sm text-neutral-900">{now.name} <span className="font-normal text-neutral-500">{step + 1} of {STEPS.length}</span></b>
        <div className="ml-auto flex gap-2">
          <button onClick={next} className="h-9 rounded-full bg-neutral-800 px-4 text-sm text-neutral-50 hover:bg-neutral-700">
            {step + 1 < STEPS.length ? "next" : "finish"}
          </button>
          <button onClick={quit} className="h-9 rounded-full border border-neutral-300 px-3 text-sm text-neutral-600 hover:border-neutral-500">quit</button>
        </div>
      </div>
      <p className="text-sm text-neutral-700">{left > 0 ? now.how : "Time. Shake your hands out, then carry on."}</p>
      <div className="flex justify-center">{nav}</div>
    </section>
  );
}
