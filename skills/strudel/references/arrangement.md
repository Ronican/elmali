# Arrangement, build-up and drop

Original composition guidance, reviewed 2026-11-30. Apply it when the user asks for a drop, build-up, rising part, layered entries or a full-track shape. A targeted edit keeps the existing form.

## Write the form with arrange

`arrange([bars, pattern], ...)` plays each section for that many bars at the normal note rate. Make the bar counts add up to the actual loop length for the tempo and duration (60 s is 30 bars at 120 BPM, 32 bars at 128 BPM), otherwise the last section is cut off or the form restarts early. Build named layers first, then list which layers each section stacks. A `<...>` list with N values inside an N-bar section steps once per bar from the first bar of that section, so use it for ramps.

A useful 32-bar shape, adjusted to the request: intro 4 (pulse and one colour) · groove 8 (add bass, then clap) · build 4 (kick out, tension rising) · gap 1 · drop 11 (full groove plus the new element) · outro 4 (layers leave). The last bar must lead back into the first.

## Bring layers in one at a time

Each new section should add or remove one or two audible things. Keep earlier layers recognizable so the listener hears what changed. A rising instrument needs at least two stages: first sparse, quiet and filtered; later brighter, denser or higher. Contrast in electronic music comes mostly from adding and subtracting layers.

## Build-up

Choose two or three of these, not all:
- Accelerate one percussion sound: `s("elmali_snare*<4 8 16 16>").gain("<0.06 0.08 0.1 0.12>")`, or the same with the shaker for a softer style.
- Open a filter step by step: `.cutoff("<300 600 1200 2400>")` on a repeated bass or chord.
- Remove the kick, and usually the low bass, so their return is the event.
- Raise register or note density of one line.

## The gap and the drop

The bar before the drop should be thinner than the build: a single hit, a held quiet chord or silence. The drop is a contrast, so it restores the kick and low end together and introduces one thing not heard before (a hook, a brighter bass tone, a busier hat). A drop that only repeats the earlier groove sounds like no drop. Create impact with contrast and register, not by pushing gains toward the limit; leave headroom because the layers add up.

## Low end and balance

Kick and bass share the low range: put bass notes between kicks (`"~ c2 ~ c2"`) or keep them short with `decay` and `sustain(0)`. This is arrangement, not sidechain compression, which this runtime does not offer. Give each layer its own range: bass low, chords middle, hook and hats high. When the hook enters, lower the pad rather than adding gain.

## Evidence

Verified full-form examples: `elmali-techno-drop-form` and `elmali-deep-house-drop-form`. They show technique, not a template; compose new motifs and vary the section lengths and build method to fit the request. Runtime checks do not prove that a drop feels good; listening stays pending.

Sources: [Dramatic Arc](https://makingmusic.ableton.com/dramatic-arc), [Arranging as a Subtractive Process](https://makingmusic.ableton.com/arranging-as-a-subtractive-process), [Elements of Song Form](https://makingmusic.ableton.com/common-forms-1-elements-of-song-form), [song structure lesson](https://learningmusic.ableton.com/song-structure/song-structure.html), Beatport peak-time techno guide, [Strudel factories](https://strudel.cc/learn/factories/). Links and original paraphrase only; no text, audio or examples were copied. Accelerating rolls, filter ramps, the pre-drop gap and the level advice are original project practice, not claims from those pages.
