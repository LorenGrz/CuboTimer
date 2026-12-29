import type { Case } from "./cases";
import { PATH, TWO_LOOK_OLL, TWO_LOOK_PLL } from "./progress";

export type Demo = { title: string; text: string; alg: string };
export type Lesson = {
  id: string;
  title: string;
  /** What you get from it, in a line. */
  goal: string;
  text: readonly string[];
  demos?: readonly Demo[];
  cases?: readonly Case[];
  /** The exercise that goes with it. */
  exercise?: "cross" | "solve" | "f2l";
  tips: readonly string[];
};

/** Fridrich (CFOP) from the cross to racing, in the order it is usually learnt. */
export const LESSONS: readonly Lesson[] = [
  {
    id: "cruz",
    title: "La cruz, abajo y planeada",
    goal: "Cruz blanca en 8 movimientos o menos, sin mirarla.",
    text: [
      "Poné el blanco abajo desde el primer día. Si hacés la cruz arriba después tenés que dar vuelta el cubo, y en ese giro perdés de vista las parejas.",
      "Pensá las cuatro aristas por su orden alrededor del blanco: azul, rojo, verde, naranja. Alcanza con que queden bien entre ellas; un giro de D al final las alinea con los centros.",
      "Cualquier cruz sale en 8 movimientos o menos. En la inspección de 15 segundos planeás los cuatro y los hacés con los ojos ya puestos en la primera pareja.",
    ],
    exercise: "cross",
    tips: [
      "Practicá planear una arista y hacerla con los ojos cerrados. Cuando sale siempre, dos. Después las cuatro.",
      "Elegí R, L, D y U antes que F y B: no te obligan a cambiar el agarre.",
    ],
  },
  {
    id: "f2l",
    title: "F2L: las parejas",
    goal: "Meter esquina y arista juntas, cuatro veces, casi sin parar.",
    text: [
      "Cada pareja es una esquina blanca y la arista con sus dos colores. Las llevás arriba, las separás si quedaron mal pegadas, las juntás y entran con un solo gesto.",
      "Hay 41 situaciones, pero no se memorizan de una: todas terminan en una de las cuatro entradas de acá abajo. Entendé esas y usá las 41 para mejorar las que hoy te salen largas.",
    ],
    demos: [
      {
        title: "Separadas, entra por la derecha",
        text: "Los colores de arriba son distintos. La derecha baja a buscar la pareja.",
        alg: "R U R'",
      },
      {
        title: "Separadas, entra por el frente",
        text: "Es el espejo de la anterior.",
        alg: "F' U' F",
      },
      {
        title: "Ya armada, por la derecha",
        text: "La esquina y la arista vienen pegadas como en el cubo resuelto.",
        alg: "U R U' R'",
      },
      {
        title: "Ya armada, por el frente",
        text: "El espejo de la pareja armada.",
        alg: "U' F' U F",
      },
    ],
    exercise: "f2l",
    tips: [
      "Mientras metés una pareja, buscá la que sigue. Si para eso tenés que ir más lento, andá más lento: parar entre parejas cuesta más que girar despacio.",
      "Evitá girar todo el cubo. Antes de un y, fijate si la pareja entra por atrás.",
      "Metela primero en el lugar de atrás: así los de adelante quedan a la vista para las últimas.",
    ],
  },
  {
    id: "oll2",
    title: "Orientar en dos pasos",
    goal: "Toda la cara amarilla con 10 algoritmos en vez de 57.",
    text: [
      "Primero la cruz amarilla, sin mirar las esquinas. Después una de siete situaciones de esquinas.",
      "Con esto ya terminás cualquier cubo. Los 57 vienen después, y estos siete son parte de esos 57: no se tira nada.",
    ],
    demos: [
      {
        title: "Una línea",
        text: "Poné la línea acostada.",
        alg: "F R U R' U' F'",
      },
      {
        title: "Una L",
        text: "Con dos capas de frente en vez de una.",
        alg: "f R U R' U' f'",
      },
      {
        title: "Solo el punto",
        text: "Los dos anteriores, uno detrás del otro.",
        alg: "F R U R' U' F' f R U R' U' f'",
      },
    ],
    cases: TWO_LOOK_OLL,
    tips: [
      "R U R' U' es el gesto que más vas a repetir. Hacelo hasta que salga solo, contando 1, 2, 3, 4.",
    ],
  },
  {
    id: "pll2",
    title: "Permutar en dos pasos",
    goal: "Terminar el cubo con 6 algoritmos en vez de 21.",
    text: [
      "Primero las esquinas. Buscá faros: dos esquinas iguales en un costado. Si hay, van a la izquierda y es la T. Si no hay en ningún lado, es la Y.",
      "Después las aristas: U hacia un lado, U hacia el otro, H o Z.",
    ],
    cases: TWO_LOOK_PLL,
    tips: [
      "Mirá solo dos costados para reconocer: el frente y la derecha alcanzan.",
    ],
  },
  {
    id: "pll",
    title: "Los 21 de permutar",
    goal: "Uno solo en vez de dos, en cada resolución.",
    text: [
      "Se aprenden antes que los 57 de orientar porque son menos y porque aparecen siempre.",
      "Van de a pares: A con A, J con J, R con R. Las cuatro G al final, todas juntas, porque se confunden entre ellas.",
    ],
    cases: PATH.filter((c) => c.set === "pll" && !TWO_LOOK_PLL.includes(c)),
    tips: [
      "Al ejecutarlo, no frenes para acomodar la capa: el último U se hace en el mismo envión.",
      "Tres por día y repaso. Uno que falla vuelve enseguida; uno que sale vuelve más espaciado.",
    ],
  },
  {
    id: "oll",
    title: "Los 57 de orientar",
    goal: "Cara amarilla de una sola mirada.",
    text: [
      "Agrupalos por la forma que hacen los amarillos: T, pez, rayo, L. Dentro de un grupo, los costados dicen cuál es.",
      "Seguí usando los dos pasos para los que todavía no sabés. Así cada caso nuevo ya te sirve ese mismo día.",
    ],
    cases: PATH.filter((c) => c.set === "oll" && !TWO_LOOK_OLL.includes(c)),
    tips: ["Los puntos, los que no tienen ninguna arista, van al final."],
  },
  {
    id: "competir",
    title: "Resolver como en competencia",
    goal: "Un cubo de corrido, sin pausas.",
    text: [
      "Tenés 15 segundos para mirar. Usalos para la cruz entera y, cuando te sobre, para ver dónde va a quedar la primera pareja.",
      "La velocidad sale de no parar, no de girar rápido. Un ritmo parejo le gana a tirones con pausas para pensar.",
      "Filmate o usá el timer y mirá dónde se te va el tiempo. Como guía, el F2L se lleva la mitad de la resolución: ahí es donde más se gana.",
    ],
    exercise: "solve",
    tips: [
      "Una sesión que rinde: 10 cruces planeadas, 10 F2L lentos sin parar, los casos del día y un promedio de 12.",
      "Después de un cubo malo, resolvé esa misma mezcla otra vez despacio y mirá qué harías distinto.",
      "Si al soltar el cubo queda una capa a medio girar más de 45 grados, son 2 segundos de penalización.",
    ],
  },
];
