let ctx: AudioContext | null = null;

function tone(freq: number, at: number, dur: number, vol: number): void {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(vol, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + dur);
}

/** Synthesized cues, no audio files: inspection warnings at 8 and 12 s, a tick on start and on stop. */
export function play(cue: "warn" | "start" | "stop"): void {
  if (typeof AudioContext === "undefined") return;
  ctx ??= new AudioContext();
  const t = ctx.currentTime;
  if (cue === "warn") tone(880, t, 0.12, 0.12);
  else if (cue === "start") tone(660, t, 0.06, 0.08);
  else tone(440, t, 0.09, 0.1);
}

export function buzz(pattern: number | number[]): void {
  // iOS Safari has no vibrate, even though lib.dom types it.
  if ("vibrate" in navigator) navigator.vibrate(pattern);
}
