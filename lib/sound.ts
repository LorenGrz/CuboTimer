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

/** Synthesized cues, no audio files: a soft strike per point, two warm tones for the win. */
export function play(cue: "point" | "win"): void {
  if (typeof AudioContext === "undefined") return;
  ctx ??= new AudioContext();
  const t = ctx.currentTime;
  if (cue === "point") tone(520, t, 0.07, 0.07);
  else {
    tone(523, t, 0.3, 0.18);
    tone(784, t + 0.22, 0.5, 0.18);
  }
}

export function buzz(pattern: number | number[]): void {
  // iOS Safari has no vibrate, even though lib.dom types it.
  if ("vibrate" in navigator) navigator.vibrate(pattern);
}
