// The hands of LorenGrz/MecanografiaGame, in one colour.
// Left hand, traced from a real hand and simplified. Each finger grows from a point on the knuckle line:
// [base x, base y, length, tilt in degrees, base width, tip width], little finger to thumb.
const FINGERS = [
  [46, 122, 62, -16, 27, 21],
  [76, 108, 86, -7, 30, 24],
  [106, 104, 97, 2, 31, 25],
  [136, 110, 85, 12, 30, 24],
  [154, 152, 60, 42, 33, 25],
] as const;

// Drawn over the finger roots so every finger seems to grow out of it; curves inward between the index
// and the thumb.
const PALM =
  "M36 128 C36 112 70 100 106 100 C130 100 146 104 150 116 Q150 132 158 140 L150 180 Q142 202 118 204 L70 204 Q48 202 42 180 Z";

/** A finger pointing up from (0, 0) and narrowing to a round tip; its root hides under the palm. */
const fingerPath = (length: number, base: number, tip: number) =>
  `M${-base / 2} 34 L${-tip / 2} ${tip / 2 - length} A${tip / 2} ${tip / 2} 0 0 1 ${tip / 2} ${tip / 2 - length} L${base / 2} 34 Z`;

function Hand({ right = false }: { right?: boolean }) {
  return (
    <g transform={right ? "translate(440 12) scale(-1 1)" : "translate(4 12)"}>
      {FINGERS.map(([x, y, length, tilt, base, tip]) => (
        <path
          key={x}
          d={fingerPath(length, base, tip)}
          transform={`translate(${x} ${y}) rotate(${tilt})`}
          // A background-coloured outline keeps neighbouring fingers apart in a single colour.
          stroke="var(--fondo)"
          strokeWidth={4}
          paintOrder="stroke"
        />
      ))}
      <path d={PALM} />
    </g>
  );
}

/** Two flat hands on the pad, like a stackmat. Their colour comes from the phase (globals.css), their height
 * from --hands, set by App per screen: twice as big on desktop, smaller on short screens, where a 7x7
 * scramble fills the height. App also lifts the desktop cube by half of it. */
export function Hands() {
  return (
    <svg
      viewBox="0 0 444 220"
      fill="currentColor"
      className="hands h-(--hands) w-auto"
      aria-hidden
    >
      <Hand />
      <Hand right />
    </svg>
  );
}
