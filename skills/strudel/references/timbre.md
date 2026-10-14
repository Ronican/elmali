# Instruments and timbre — focused reference

Original practical synthesis, reviewed 2026-10-12. Instrument name, musical role and available sound are different: “piano chords” requests a role/articulation, but this manifest contains no piano recording. Describe an approximation plainly.

| Sound or role | What to listen for | Available approach and limit |
|---|---|---|
| Kick | Short low attack marking pulse | Local `elmali_kick`; do not invent a 909 bank. |
| Bass | Low line connecting rhythm and harmony | Sine for smooth fundamental; triangle for a little edge; filtered sawtooth for a more pronounced tone. Keep release short around the kick. |
| Keys / piano / electric piano | Clear attack, decaying body; chords or answering notes | Short triangle/sine chord voices suggest a soft keyboard role; no piano/Rhodes realism claim. |
| Pad / strings | Slow onset, sustained background | Quiet sine/triangle with longer attack/release; this is a synth pad, not sampled strings. |
| Pluck / guitar-like role | Fast onset, quick decay, notes with space | Triangle or filtered sawtooth, low sustain, short decay; no guitar instrument installed. |
| Lead | Foreground melodic identity | Filtered sawtooth/square for edge, triangle for softness; use rests and restrained gain. |
| Percussion | Transients, metallic/noise texture and rhythmic contrast | Local synthesized closed/open hats, clap, snare, shaker, conga, bongo and tom; use exact manifest names. These are drum-machine samples, not acoustic recordings. No rim sample or automatic hat choke group. |
| Vocal / brass / acoustic instruments | Formants, breath, expressive articulation | No corresponding voices or soundfonts. Offer a synthesized melodic role without pretending it is a recording. |

A sine is smooth with one principal frequency; triangle is softer than a rich sawtooth, while square has a hollow/buzzy character. Pitch chooses note height; the waveform's harmonics help determine colour. Playing the same notes with different envelope/filter settings changes articulation without rewriting the melody.

Attack sets onset rise; decay falls from the initial peak; sustain is a level while held; release fades after the note ends. Short attack/decay and low sustain suggest a pluck. Longer attack and release soften a pad. Duration and envelope both affect overlap: a long release on fast notes can build excessive energy.

Lower cutoff removes bright upper partials; resonance emphasizes the cutoff area and can become sharp. Modest per-note cutoff/gain variation can provide movement. Do not describe accepted numeric control data as guaranteed continuous audio-rate modulation. Keep gain/pan/envelope/filter values inside the runtime ranges. Sound-design “warmth” comes from colour and articulation; muting the master is not warmth.

Delay echoes can answer a sparse phrase; feedback/tails compete with future notes. Leave rhythmic space and keep low bass mostly dry. Pan upper voices gently; keep the low foundation centred. Unsupported highpass, distortion, bit-crush, chorus, convolution, tape wow/noise and sidechain controls must not be emitted. Approximate with legal pitches, rests, gain/envelope/cutoff and clearly state what cannot be recreated.

Sources: [Ableton Learning Synths](https://learningsynths.ableton.com/en/), [Strudel synths](https://strudel.cc/learn/synths/), [Strudel effects](https://strudel.cc/learn/effects/). No preset, waveform recording or third-party patch copied.
