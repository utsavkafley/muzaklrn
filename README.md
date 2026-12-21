# muzaklrn

Guitar practice: a key, its modes, the chords they build, and how each one feels.

## The page

One screen: a title you can change, the neck, the sheet, and a transport at the foot. Everything else is in panels under the sheet, one open at a time.

- **Title** — key, mode and the scale under your fingers: the whole mode, or the minor pentatonic, major pentatonic or blues scale on the same root. The mode builds the chords.
- **Position** — the five boxes for a pentatonic; otherwise five frets, named for the open-chord shape they sit around.
- **The neck** — tap any note for what it is, how it feels and where else it lives.
- **The sheet** — the progression, with the line the app plays over each chord written under it as tab. A playhead follows in time and the note sounding is lit: amber when the app plays, black when it's your turn. Licks and box connections are written out the same way. On a phone the bar playing and the next one sit above the transport.
- **Transport** — play, tempo and what's coming. The metronome button has the click (every beat, 2 and 4, only the 1, or two bars on and two of silence), swing and tap tempo.
- **Chords** — tap chords into bars, or start from a preset (12-bar blues is under Mixolydian). Pick a bar to turn it into another chord on its root; italics are outside the key.
- **Shapes** — how to hold each chord; the app strums the one you see.
- **Strum** — six patterns, drawn as the hand moves. "I'll strum" mutes the app's chords.
- **Lead** — backing only (with a limit to improvise inside), chord tones, triad shapes, connect boxes, or licks. Trade leaves you the same number of bars to answer in.
- **Notes** — edit the scale, number notes from the chord or the key, outline the next chord on the neck, and read about the mode.
- **Drill** — the scale from root to root as tab, with picking marked. Press "Clean" when a time round was even: it notes the tempo and adds 5.
- **Today's 15 min** — hands, rhythm, connecting boxes, improvising. Each step sets the page up in your key and counts itself down.

Colours: a note of the home chord is home, a note a half step from the tonic is tension, the rest is away. A chord whose triad has two home notes is home; one with a tension note is tension. A 7th never changes a chord's colour.

The session, the days practised and the best clean tempos are kept in this browser.

## Run it

```bash
npm install
npm run dev
```

## Deploy (Vercel)

Push to GitHub, import in Vercel — zero config. Everything is client-side (Web Audio); no server, no database.
