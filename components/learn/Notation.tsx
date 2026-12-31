import { apply, solved, type Face } from "@/lib/cube";
import { Net } from "@/components/Net";

const FACES: { face: Face; name: string }[] = [
  { face: "U", name: "Arriba" },
  { face: "D", name: "Abajo" },
  { face: "F", name: "Frente" },
  { face: "B", name: "Atrás" },
  { face: "R", name: "Derecha" },
  { face: "L", name: "Izquierda" },
];

const MOVES: {
  move: string;
  size: number;
  text: string;
  /** The same turn in the letters of a scramble, that has no name for it. */
  as?: string;
}[] = [
  {
    move: "R",
    size: 3,
    text: "Un cuarto de vuelta, como el reloj mirando esa cara.",
  },
  { move: "R'", size: 3, text: "Un cuarto de vuelta al revés." },
  { move: "R2", size: 3, text: "Media vuelta." },
  {
    move: "M",
    size: 3,
    text: "La capa del medio, hacia abajo. Solo en los algoritmos.",
    as: "Rw' R",
  },
  { move: "Rw", size: 4, text: "Dos capas juntas. Desde 4x4." },
  { move: "3Rw", size: 6, text: "Tres capas juntas. En 6x6 y 7x7." },
];

/** How to read a scramble or an algorithm: the six faces, then each kind of move drawn on the cross it leaves. */
export function Notation() {
  return (
    <div className="flex max-w-xl flex-col gap-8">
      <section className="flex flex-col gap-4">
        <ul className="grid grid-cols-2 gap-x-6 gap-y-3">
          {FACES.map(({ face, name }) => (
            <li key={face} className="flex items-center gap-3">
              <span
                className="grid size-9 place-items-center rounded-lg font-mono text-sm font-semibold text-[#0d0d0f] ring-1 ring-veta"
                style={{ background: `var(--c-${face})` }}
              >
                {face}
              </span>
              <span>{name}</span>
            </li>
          ))}
        </ul>
        <p className="text-sm leading-relaxed text-apagado">
          Para mezclar, blanco arriba y verde de frente. Para armar, amarillo
          arriba y verde de frente: las letras son los mismos lados, con otros
          colores.
        </p>
      </section>

      <ul className="flex flex-col">
        {MOVES.map(({ move, size, text, as = move }) => (
          <li
            key={move}
            className="grid grid-cols-[4rem_1fr_auto] items-center gap-4 border-t border-veta py-4"
          >
            <span className="font-mono text-2xl">{move}</span>
            <span className="text-sm text-apagado">{text}</span>
            <Net
              net={apply(solved(size), as)}
              label={`El cubo después de ${move}`}
              className="w-24"
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
