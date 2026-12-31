import type { Frame } from "./color";

/** The size the tracker works at: small enough for a phone to read 30 times a second. */
export const WORK = { width: 320, height: 240 };

export type CameraError = "denied" | "missing" | "busy" | "unsupported";

export async function openCamera(
  facing: "user" | "environment",
): Promise<MediaStream> {
  const media = navigator.mediaDevices as MediaDevices | undefined;
  if (!media) throw new Error("unsupported" satisfies CameraError);
  try {
    return await media.getUserMedia({
      audio: false,
      video: {
        facingMode: facing,
        width: { ideal: 640 },
        height: { ideal: 480 },
        frameRate: { ideal: 60 },
      },
    });
  } catch (e) {
    const name = e instanceof DOMException ? e.name : "";
    const why: CameraError =
      name === "NotAllowedError" || name === "SecurityError"
        ? "denied"
        : name === "NotReadableError"
          ? "busy"
          : "missing";
    throw new Error(why, { cause: e });
  }
}

/** Whether it looks at whoever is in front of the screen: every webcam, and the selfie one of a phone. */
export const looksBack = (stream: MediaStream): boolean =>
  stream.getVideoTracks()[0]?.getSettings().facingMode !== "environment";

/** How long a camera may take to answer before saying so: one held by another app can hang without an error. */
export const SLOW_MS = 5000;
export const SLOW_TEXT =
  "La cámara no responde. Cerrá las otras pestañas o apps que la estén usando y probá de nuevo. Si sigue igual, cerrá y abrí el navegador.";

/** The part of the video used, always 4:3 and centred: x, y, width, height. */
export function crop(w: number, h: number): [number, number, number, number] {
  const k = Math.min(w / 4, h / 3);
  return [(w - 4 * k) / 2, (h - 3 * k) / 2, 4 * k, 3 * k];
}

/** Calls `onFrame` with every new video frame, shrunk; returns how to stop. */
export function watch(
  video: HTMLVideoElement,
  onFrame: (f: Frame) => void,
): () => void {
  const canvas = document.createElement("canvas");
  canvas.width = WORK.width;
  canvas.height = WORK.height;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  let on = true;
  let seen = -1;
  const tick = () => {
    if (!on) return;
    if (g && video.videoWidth && video.currentTime !== seen) {
      seen = video.currentTime;
      const [x, y, w, h] = crop(video.videoWidth, video.videoHeight);
      g.drawImage(video, x, y, w, h, 0, 0, WORK.width, WORK.height);
      onFrame(g.getImageData(0, 0, WORK.width, WORK.height));
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return () => {
    on = false;
  };
}
