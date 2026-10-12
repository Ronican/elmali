# Notes, scales and harmony — focused reference

Original teaching synthesis, reviewed 2026-10-12. This is guidance for decisions, not code validation or a promise of emotion.

## Explain to a beginner

- Nota/pitch is how high or low a sound is; octave/register is its height range. Do re mi fa sol la si corresponds to C D E F G A B in fixed-do naming, not every movable-do tradition. A sharp (#) raises one semitone; a flat (b) lowers one. C4 to C5 spans twelve semitones. A scale/dizi is a set of candidate pitches; the key/tonal centre gives a sense of home.
- Major uses semitone steps 2–2–1–2–2–2–1; natural minor uses 2–1–2–2–1–2–2. C major is C D E F G A B; A natural minor is A B C D E F G. Neither scale guarantees happy/sad. Dorian is minor with a raised sixth; pentatonic offers fewer note choices. A makam includes practices beyond selecting a Western scale: request sources rather than inventing equivalence.
- Chord/akor means simultaneous notes; arpeggio means sounding its notes in sequence. A major triad has offsets 0,4,7; minor 0,3,7. Seventh colours: maj7 = 0,4,7,11; m7 = 0,3,7,10; dominant7 = 0,4,7,10. Adding notes is not automatically more soulful.

## Make harmonic movement audible

Choose a tonal centre and a small palette before generating notes. An original A-minor study can alternate Am7 (A C E G) and Fmaj7 (F A C E), keeping A/C/E as common tones. Let the bass state A then F; the upper voices need not duplicate every low root. Use close middle voices, with the top voice moving by a small step when possible. Avoid a dense chord cluster in the bass register.

An inversion changes which chord tone is lowest. Voicing chooses register, spacing and doubling. Voice leading is the path each voice takes between chords: retain a shared pitch or move to a nearby pitch rather than leap every voice together. A bass movement and a held upper voice can create development with very few notes.

For tension/release, place a passing/approach note on a weak subdivision, return to a chord tone on a stronger beat, or defer the final note until the answer. A two-note motif with a clear rhythm often carries more identity than an unbroken scale run. Establish the motif, repeat it, change its ending, leave a rest, return. Respect a user's existing key and melody on a targeted rhythm/bass edit.

## Realize it in Elmali

Use explicit `note(...)` pitch names with octaves and `stack(...)` for chord voices. Public `scale`, chord-symbol/voicing helpers and xenharmonic/frequency systems are not assumed in the core+mini evaluation scope. Spell the intended pitches manually; do not emit unresolved `chord`, `scale`, `freq` or nonzero sample `n` controls. The retrieved original recipes provide complete checked examples when available. Any new pitch combination still requires validation of the complete candidate.

Sources: [keys/scales](https://learningmusic.ableton.com/notes-and-scales/keys-and-scales.html), [seventh chords](https://learningmusic.ableton.com/advanced-topics/seventh-chords.html), [voicings](https://learningmusic.ableton.com/advanced-topics/voicings.html), [inversions](https://learningmusic.ableton.com/advanced-topics/inversions.html). Interval examples and suggested study are original; no song transcribed.
