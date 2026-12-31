# 0013. A learning section that follows the cube with the camera

## Status

Accepted

## Date

2026-12-29

## Context

Loren is learning the last layer of Fridrich and asked for a section in the timer that teaches the method
up to racing: tutorials, exercises, the cases as usually taught, guided solves, and a live camera that
tells every turn, the front and the back ones too, and shows the case and its algorithm as they come up.

## Decision

- A route of its own, `/aprender`, loaded apart from the timer, with its own progress in localStorage.
- Model-based tracking in plain TypeScript, no ML and no OpenCV. A 3D cube of unknown colours is fitted to
  a 320x240 frame, so nothing has to be scanned one flat side at a time; the readers then add up what every
  sticker looked like and keep only cubes that can exist. An algorithm under way is followed by which of
  its steps explains the picture.
- The white side is found by shape and not by colour (`Fitter.white`): four dark holes in a square round a white
  middle. A search that starts from strong colour gives up on a white side over a white shirt.
- What was read of a side is turned until it is of one cube with the others (`settle`): held flat in front of
  the camera it does not say which way it was up. A side is replaced when it is read again, never dropped.
- Two camera spots: across from the solver (webcam, sees the back) and on their side (a propped phone).
- A mixed cube is known once its six sides were seen, in any order. If the cross is done unseen, one turn of the
  whole cube is enough to read it.
- What a guided solve asks for is always a case of the list in "Estudiar", with the same drawing and the same moves.
  For the cross that means 23 cases, one for each place an edge can be in (`crossCases`), that leave the other
  three alone: about 9.3 moves on average against 5.7 of the best cross, but each move can be told what it is for.
- Everything is told with green in front and the cube is never turned round: a pair of the back has its own version
  of the algorithm of its case (`Case.places`), so about one pair in five has a turn of the back face. The first
  version turned the cube to bring each pair to the front, and it was what slowed the solve the most.
- Hands hide the cube and one sticker, or a shirt, may look like a cube for a moment. The real one does not change
  its size or jump from a picture to the next (`Place`): on recorded solves that took the jumps from 34 to 4.
- A solve ends when the cube is seen solved, not when the moves of the plan are over. The turns of the top before
  and after an algorithm can be done in any way.
- The picture is shown as in a mirror unless the camera looks away from the screen. Some webcams already give it
  mirrored: six sides that are only a cube the other way round say so.
- The 3D cube shows a turn as it is made; if several were skipped only the colours change.
- The clock starts with the first turn after the cube was known.
- The solver is CFOP on purpose (optimal cross by table, pairs by search, one-look OLL and PLL): it
  teaches the method, not the shortest solution.
- OLL and PLL are the ones of Cuby's video, with the typo of OLL 40 fixed and
  without the `U` some start or end with: next to the turn that lines the top up, it was two turns for nothing. F2L cases are computed.

## Alternatives considered

- A trained network: needs labelled video of hands turning cubes, and a runtime of several MB.
- Reading each frame from scratch: hands hide too many stickers, and the back is never in view.
- A Bluetooth cube: exact, but needs that hardware.

## Consequences

- Following a pair done the solver's own way can fail when turning fast; the cube is read again by turning
  it round once.
- Tuned with recorded footage of one stickerless cube in one room; tested in CI with a fake camera
  (`vision/scene.ts`). Other cubes and rooms may need other thresholds in `eye.ts` and `fit.ts`.
- Offline, the section works after it was opened once online.
