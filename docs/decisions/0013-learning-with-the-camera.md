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
- Model-based tracking in plain TypeScript, no ML and no OpenCV. The cube's state is known (scanned, or
  solved at the start), so each frame only asks which of a few next states explains the 27 stickers in
  view. A turn of a hidden side shows in the rows it moves on the sides in view. The pose is a random
  local search on a 320x240 frame, a few ms per frame.
- Two camera spots: across from the solver (webcam, sees the back) and on their side (a propped phone).
- Colours start from typical stickers, are learnt from the picture when the cube is not found, and then
  adapt slowly. Chroma is divided by lightness, so shade does not change it.
- The solver is CFOP on purpose (optimal cross by table, pairs by search, one-look OLL and PLL): it
  teaches the method, not the shortest solution.
- OLL and PLL are the ones of Cuby's video, with the typo of OLL 40 fixed. F2L cases are computed.
- Everything works by hand too ("Ya lo hice"), for when there is no camera.

## Alternatives considered

- A trained network: needs labelled video of hands turning cubes, and a runtime of several MB.
- Reading each frame from scratch: hands hide too many stickers, and the back is never in view.
- A Bluetooth cube: exact, but needs that hardware.

## Consequences

- Turning faster than about 5 per second skips states; with a plan it catches up, without one (free
  cross and F2L) it can lose the cube, which then has to be scanned again.
- Tuned and tested with a fake camera (`vision/scene.ts`), not with recorded footage: thresholds in
  `follow.ts` and `track.ts` may need changes after use with real cubes and rooms.
- Offline, the section works after it was opened once online.
