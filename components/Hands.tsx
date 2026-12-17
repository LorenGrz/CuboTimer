/** One hand, palm down, fingers up: four rounded fingers, a thumb and the palm. */
function Hand({ flip = false }: { flip?: boolean }) {
  return (
    <g transform={flip ? "translate(48 0) scale(-1 1)" : undefined}>
      <rect x="9" y="22" width="28" height="22" rx="9" fill="currentColor" />
      <g stroke="currentColor" strokeWidth="6" strokeLinecap="round">
        <path d="M13 26V10" />
        <path d="M20 25V5" />
        <path d="M27 25V6" />
        <path d="M34 26V12" />
        <path d="M10 37L4 28" />
      </g>
    </g>
  );
}

/** Two hands on the pad, like a stackmat. Their colour comes from the phase (globals.css), their height
 * from --hands, set by App per screen (smaller on short phones, where a 7x7 scramble fills the height;
 * App also lifts the desktop cube by half of it). */
export function Hands() {
  return (
    <svg
      viewBox="0 0 108 48"
      className="hands h-[var(--hands,3.5rem)] w-auto"
      aria-hidden
    >
      {/* Palms down, so the left hand has its thumb on the right. */}
      <Hand flip />
      <g transform="translate(60 0)">
        <Hand />
      </g>
    </svg>
  );
}
