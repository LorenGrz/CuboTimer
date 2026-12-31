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
- The cross is not guided. With it done, one turn of the whole cube is enough to read it, and the pairs, OLL
  and PLL are guided from the side the solver has in front.
- The solver is CFOP on purpose (optimal cross by table, pairs by search, one-look OLL and PLL): it
  teaches the method, not the shortest solution.
- OLL and PLL are the ones of Cuby's video, with the typo of OLL 40 fixed. F2L cases are computed.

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
