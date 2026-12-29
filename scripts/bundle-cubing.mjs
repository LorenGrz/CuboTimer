// Bundles cubing.js's scrambler into public/cubing/ before dev and build (ADR 0012). Turbopack
// copies cubing's search worker as a bare file without the chunks it imports; esbuild, which
// cubing.js is built with, keeps the worker and its chunks together. files.json lists them for the
// offline worker (public/sw.js).
import { build } from "esbuild";
import { readdir, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const out = new URL("../public/cubing/", import.meta.url);
await rm(out, { recursive: true, force: true });
await build({
  stdin: {
    contents:
      'export { randomScrambleForEvent } from "cubing/scramble";\n' +
      'export { setSearchDebug } from "cubing/search";\n',
    // Not URL.pathname: on Windows it is "/C:/…", which is no folder there.
    resolveDir: fileURLToPath(new URL("..", import.meta.url)),
    sourcefile: "cubing.js",
  },
  bundle: true,
  splitting: true,
  format: "esm",
  minify: true,
  outdir: fileURLToPath(out),
  entryNames: "cubing",
  logLevel: "warning",
});
const files = (await readdir(out)).filter((f) => f.endsWith(".js")).sort();
await writeFile(new URL("files.json", out), JSON.stringify(files));
