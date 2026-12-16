# Instruments and timbre — focused reference

Original practical synthesis, reviewed 2026-10-12. Instrument name, musical role and available sound are different: “piano chords” requests a role/articulation, but this manifest contains no piano recording. Describe an approximation plainly.

| Sound or role | What to listen for | Available approach and limit |
|---|---|---|
| Kick | Short low attack marking pulse | Local `elmali_kick` or native analog `sbd` (triangle-saturated sub kick with `penv`/`pdecay`); do not invent a 909 bank. |
| Bass | Low line connecting rhythm and harmony | Sine for smooth sub fundamental; triangle for warm edge; filtered sawtooth with `.lpenv` + `.lpdecay` for acid/punchy bass; subtle `.fm` + `.fmh` for metallic/FM club bass. Keep release short around the kick. |
| Keys / piano / electric piano | Clear attack, decaying body; chords or answering notes | Soft FM `sine` or `triangle` chords (`.fm(1.5).fmh(2).fmdecay(0.2).fmsustain(0)`) suggest warm electric-piano/bell tones; no acoustic piano recording claim. |
| Pad / strings | Slow onset, sustained background | Filtered `supersaw` (`.detune(0.2).hpf(180).lpf(1400)`) or quiet `sine`/`triangle` with longer attack/release and subtle `.vib` or step-gain accents; synth pad, not sampled strings. |
| Pluck / guitar-like role | Fast onset, quick decay, notes with space | Triangle, `sawtooth` or `supersaw` with short `.lpdecay` + `.lpenv` and low sustain; no guitar instrument installed. |
| Lead | Foreground melodic identity | Filtered `supersaw`/`sawtooth`/`square` with `.hpf(220)` to stay out of bass range, or `triangle` with subtle `.vib(4).vibmod(0.25)` for expressive softness; use rests and restrained gain. |
| Risers / sweeps / texture | Tension before drops and atmosphere | `white`, `pink` or `brown` noise with sweeping `.hpf` or `.bpf` cutoffs and gradual gain ramps. |
| Percussion | Transients, metallic/noise texture and rhythmic contrast | Local synthesized closed/open hats, clap, snare, shaker, conga, bongo and tom; use exact manifest names. These are drum-machine samples, not acoustic recordings. No rim sample or automatic hat choke group. |
| Vocal / brass / acoustic instruments | Formants, breath, expressive articulation | No corresponding voices or soundfonts. Offer a synthesized melodic role without pretending it is a recording. |

A sine is smooth with one principal frequency; triangle is softer than a rich sawtooth, while square has a hollow/buzzy character. Pitch chooses note height; the waveform's harmonics help determine colour. Playing the same notes with different envelope/filter settings changes articulation without rewriting the melody.

Attack sets onset rise; decay falls from the initial peak; sustain is a level while held; release fades after the note ends. Short attack/decay and low sustain suggest a pluck. Longer attack and release soften a pad. Duration and envelope both affect overlap: a long release on fast notes can build excessive energy.

Lower cutoff removes bright upper partials; resonance emphasizes the cutoff area and can become sharp. Use `.lpenv` + `.lpattack`/`.lpdecay` for dynamic filter-pluck motion, `.hpf` (`hcutoff`) to remove sub-bass rumble from pads, chords, leads and hats, and `.bpf` (`bandf`/`bandq`) for focused dub stabs. `.fm` (`fmi`/`fmh`/`fmdecay`) adds harmonic bite or bell/electric-piano colour; `.penv`/`pdecay` adds percussive pitch punch; `.vib` adds pitch warmth. Keep all values inside the runtime ranges. Sound-design “warmth” comes from colour and articulation; muting the master is not warmth.

Delay echoes can answer a sparse phrase; feedback/tails compete with future notes. Leave rhythmic space and keep low bass mostly dry. Pan upper voices gently; keep the low foundation centred. Worklet-only phaser, tremolo/LFO, distortion, shape, bit-crush, coarse, pulse, bytebeat, chorus, convolution, tape wow and true compressor sidechain controls remain outside the runtime and must not be emitted. Approximate cleanly with legal pitches, rests, filter envelopes, FM, `.hpf`/`.bpf`, offbeat phrasing and clearly state what cannot be recreated.

Sources: [Ableton Learning Synths](https://learningsynths.ableton.com/en/), [Strudel synths](https://strudel.cc/learn/synths/), [Strudel effects](https://strudel.cc/learn/effects/). No preset, waveform recording or third-party patch copied.
