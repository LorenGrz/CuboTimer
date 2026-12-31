# CuboTimer

A minimal speedcubing timer: hold half a second, release to start, tap or press any key to stop.
Scrambles for 2x2 to 7x7, the scrambled cube drawn as an unfolded cross, and WCA averages. Almost no
text on screen. It opens from the link, installs on the phone and works offline.

Live: https://lorengrz.github.io/CuboTimer/

## What it does

- Hold space (or the screen): everything else fades, the number and the two hands grow red, then
  green when you can let go. Running, only the number stays; stopping brings the rest back.
- WCA scrambles for 2x2 to 7x7 (random-state for 2x2 to 4x4, from cubing.js) (tap one for another), with the scrambled
  cube shown as a cross, and a notation guide behind the book icon.
- Single, ao5, ao12 and ao100 (current and best), mean and count, one list per cube; +2, DNF or
  delete per solve.
- Optional WCA inspection (15 s, warnings at 8 and 12 s, +2 and DNF), hold time, hidden running
  time, dark/light/system theme, 2 or 3 decimals, sound and vibration.

- **Aprender** (`/aprender`): Fridrich (CFOP) with the camera. **Practicar**: show the
  six sides and it guides the cross, the F2L pairs, OLL and PLL with green in front, following every turn.
  **Estudiar**: the 23 cross, 41 F2L, 57 OLL and 21 PLL cases, the same ones a solve is guided with, to play
  on a cube and practise from memory. The picture never leaves the device.

## Stack

Next.js 16 static export, React 19, TypeScript, Tailwind v4, Vitest + Testing Library, pnpm. No
backend: times and settings live in localStorage.

## Commands

| Command          | Purpose                            |
| ---------------- | ---------------------------------- |
| `pnpm dev`       | Run at `localhost:3000/CuboTimer`  |
| `pnpm test`      | Unit and component tests (Node 22) |
| `pnpm lint`      | Lint                               |
| `pnpm typecheck` | Type-check                         |
| `pnpm build`     | Static export to `out/`            |

## Architecture decisions

- Static export on GitHub Pages and a hand-written service worker for offline (ADR 0006, 0009).
- Pure logic in `lib/`: an NxN cube model, scrambles, WCA stats and the timer as a state machine
  (ADR 0002, 0011); scrambles from cubing.js, bundled by esbuild for its worker (ADR 0012).
- Dark and quiet, the sticker colours as the only colour, focus mode in plain CSS (ADR 0010).

## Lessons learned

- One sticker model for every size: each sticker has a 3D position and normal, and a move rotates
  the stickers of its layers. Drawing the cross is a projection of that.
- A timer is easier to trust as a pure `step(phase, event)` with injected times: every rule
  (early release, inspection penalties, the stopping key's release) is a unit test.
- Key and pointer events can beat a re-render: keep the phase in a ref as well as in state.
- A library with a web worker can build and still break in a bundler: check the static export in a
  browser. cubing.js's worker only worked once esbuild bundled it.

- To read turns from a camera, do not look for edges: keep a model of the cube and ask which of the
  cubes it may be now explains the colours seen. The hidden side is read from the rows it moves.

## Next steps

- Show the theme before the app loads to avoid a dark frame in the light theme.
