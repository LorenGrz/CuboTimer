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

/** Two hands on the pad, like a stackmat (App lifts the desktop cube by half their height). Their
 * colour and size come from the phase (globals.css);
 * smaller on short phones, where a 7x7 scramble already fills the height. */
export function Hands() {
  return (
    <svg
      viewBox="0 0 108 48"
      className="hands h-14 w-auto max-lg:[@media(max-height:700px)]:h-7 xl:h-16 2xl:h-20"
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
