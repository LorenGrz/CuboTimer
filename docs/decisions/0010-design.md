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
- No explanatory text: state shows through colour, size and motion. Two hands (stackmat-like SVG)
  under the number say "press here" at rest and fade out when pressed; the number turns red while
  held and green when the hold time is reached.
- Focus mode in CSS with one measurement: `data-phase` on the root; `.chrome` fades and blurs out
  and, while timing (inspection, hold, run), the number flies to the middle of the screen and grows to 85% of its width (55%
  of its height at most). `Clock` measures where the number sits at rest and sets `--focus-x`,
  `--focus-y` and `--focus-k` on the number (again when the number of characters changes, so 10.00
  still fits); stopping takes it back at once with the same transition. Reduced motion turns transitions
  off.
- Layout: cube sizes and settings on top, the scramble below (font size by cube size), the number
  in the middle, the cross and a three-line stats summary at the bottom, "by LorenGrz" small in the
  bottom right corner of the screen. On desktop the stats table and the list sit in a left column,
  mirrored by an empty column of the same width, so the whole middle column (and the number) stays
  centred on the screen; the clock is capped by that column's width (`cqi`) so a long time does not
  push it off centre, and the scramble is a step smaller at `lg`, where that column is narrowest.
  The hands are 44px at rest (28px on phones under 700px tall).
- Times, settings and the notation guide open as bottom sheets (native `<dialog>`, from
  AnotadorTruco); the guide sits behind a book icon on the left of the header, as the rulebook does
  in AnotadorTruco, and draws each move on the same cross. Tapping the scramble draws a new one (no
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
