// The right hand, and the click. A strumming pattern is one character per
// slot of the bar: D and U are accented down and up strokes, d and u lighter
// ones, x a muted scratch, - the hand passing without touching the strings.

export interface Pattern {
  id: string;
  name: string;
  /** Eight eighths or sixteen sixteenths. The hand goes down on even slots and up on odd ones. */
  hits: string;
  /** Damped straight after each strum. */
  short?: boolean;
  tip: string;
}

export const PATTERNS: Pattern[] = [
  { id: "ring", name: "let it ring", hits: "D-------", tip: "One strum a bar. Get the chord change clean before you add anything." },
  { id: "downs", name: "four downs", hits: "d-D-d-D-", tip: "A downstroke on each beat, with 2 and 4 louder. Tap your foot on all four." },
  { id: "folk", name: "down down-up, up-down-up", hits: "D-du-udu", tip: "The one in a thousand songs. Your hand still moves down on beat 3; it just misses the strings." },
  { id: "drive", name: "driving eighths", hits: "DdDdDdDd", tip: "All downstrokes, with the numbers a little louder than the “ands”. Stay loose, and rest your palm on the bridge." },
  { id: "chop", name: "backbeat chop", hits: "x-D-x-D-", short: true, tip: "Scratch on 1 and 3, chord on 2 and 4. Lift your fretting fingers right after each chord to cut it short." },
  { id: "funk", name: "sixteenths", hits: "Dxxuxu-uDx-uDxxu", tip: "Your hand never stops: down-up-down-up on every sixteenth. Start slow, around 60 bpm." },
];
export const patternOf = (id: string) => PATTERNS.find((p) => p.id === id) ?? PATTERNS[0];

/** What the pattern does on a sixteenth of the bar (0 to 15); "-" for nothing. */
export const hitAt = (p: Pattern, sixteenth: number) =>
  (p.hits.length === 16 ? p.hits[sixteenth] : sixteenth % 2 === 0 ? p.hits[sixteenth / 2] : "-");

export type ClickMode = "all" | "backbeat" | "one" | "gaps";
export const CLICKS: { value: ClickMode; label: string; tip: string }[] = [
  { value: "all", label: "every beat", tip: "The click on all four beats." },
  { value: "backbeat", label: "2 and 4", tip: "The click is the snare. You supply 1 and 3." },
  { value: "one", label: "only the 1", tip: "One click a bar. Count the other three yourself." },
  { value: "gaps", label: "drops out", tip: "Two bars with everything, then two bars of silence. Keep playing, and see if you land with it when it comes back." },
];

/** Bars where everything goes quiet and you hold the time: the second pair of every four. */
export const silentBar = (mode: ClickMode, bar: number) => mode === "gaps" && bar % 4 >= 2;

export function clickOn(mode: ClickMode, bar: number, beat: number): boolean {
  if (silentBar(mode, bar)) return false;
  return mode === "backbeat" ? beat % 2 === 1 : mode === "one" ? beat === 0 : true;
}
