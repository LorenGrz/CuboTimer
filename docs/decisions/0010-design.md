# 0010. Dark, quiet design with a CSS focus mode

## Status

Accepted

## Date

2026-12-17

## Context

Loren asked for a minimalist, good-looking cube timer, with the functions of cstimer and
cronometrocubero but little noise: "less text is better". The scramble and the number must read
well; holding should make everything else disappear and the hands and number grow, then only the
number while it runs, and everything back on stop, all animated.

## Decision

- Near-black (`#0d0d0f`) with a light theme and Sistema; the six WCA sticker colours are the only
  colour on screen. Red and green (the R and F stickers) double as "holding" and "let go".
- Martian Mono for the number and the scramble (tabular, readable moves), Instrument Sans for the
  few labels.
- No explanatory text: state shows through colour, size and motion. Two hands (the flat hands of
  MecanografiaGame, in one colour) under the number say "press here" at rest; held, they turn red with
  the number and green when the hold time is reached, and they fade out when the first press arms the
  inspection and once the time (or the inspection) runs.
- Focus mode in CSS with one measurement: `data-phase` on the root; `.chrome` fades and blurs out.
  The number and the hands sit in one stage (`Clock`'s `.stage`), scaled round the number's centre. Held
  (hold, ready, also during the inspection) the stage goes to the middle of the screen with the number
  at 65% of its width (the stage at 85% of the height at most), so the red and green hands grow with it;
  timing (inspection, run) the number alone goes there at 75% (55% of the height at most) and the
  hands fade. `Clock` measures where the number and the stage sit at rest and sets `--stage-x/o`,
  `--time-y/k` and `--hold-y/k` on the stage (again when the number of characters changes, so 10.00 still fits);
  stopping takes it back at once with the same transition. Reduced motion turns transitions off.
- Layout: cube sizes and settings on top, the scramble below (font size by cube size), the number
  in the middle, the cross and a three-line stats summary at the bottom, "by LorenGrz" small in the
  bottom right corner of the screen. On desktop (from 1024px) two side tracks of the same `--side`
  width (14rem to 21rem, 20vw, so the cross is at least its old 256px from 1280px; the app up to
  1800px, `max-w-app`) keep the number in the middle of the screen: the stats table and the list on
  the left, top-aligned, at their usual size so the times fit; the cross on the right, tall (B under D,
  half a turn round, so three faces fill the track and each is a third bigger; at most 80dvh tall; under about 600px tall a 7x7 can still push it past the bottom, where
  the middle column already overflows), level with the
  number (lifted by half of `--hands` plus the gaps and chips under it). The clock is capped by the
  middle column's width (28cqi, 26cqi from `xl` for some air from the cross; minutes or three decimals 23, 20 or 17cqi by length) and, on desktop only,
  by 30% of the screen height up to 20rem; phones keep their old size. The scramble is a step
  smaller at `lg`, where the middle is narrowest, and a step bigger at `2xl`. `--hands` is 56px on
  phones (28px under 700px tall); on desktop it is twice that to fill the space under the number
  (112px, 128px at `xl`, 160px at `2xl`), giving way to the height first (30dvh − 7rem, so 160px from about 910px tall, never under
  56px) so a 7x7 still fits a short laptop without shrinking the number. The gap above and below the
  hands (`--stack`) grows with the height the same way, from 20px to 32px. The +2, DNF and delete chips
  shown under the hands right after a solve are `--chips` tall: 44px on phones, on desktop 6dvh between
  44px and 56px with bigger type.
- Times and settings open as bottom sheets (native `<dialog>`, from AnotadorTruco). The book icon on the
  left of the header goes to the learning section (ADR 0013), where the notation guide is a topic of
  "Estudiar" and draws each move on the same cross. Tapping the scramble draws a new one (no
  extra button).
- Sticker rects are outlined with `--sticker-line` so white reads on the light theme.
- Inspection warns without sound too: the countdown turns orange at 8 s and red at 12 s.

## Alternatives considered

- Everything visible while running, like cstimer: noisier, and Loren asked for the opposite.
- An animation library: the transitions are a few properties on one attribute.

## Consequences

- New UI states only need a `data-phase` selector in `app/globals.css`.
- The number shrinks one step past five characters (minutes, three decimals) so the grown number
  still fits a phone.
