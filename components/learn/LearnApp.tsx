"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Case } from "@/lib/learn/cases";
import { loadLearn, saveLearn, type Learn } from "@/lib/learn/progress";
import { registerServiceWorker } from "@/lib/install";
import { load } from "@/lib/storage";
import { keepAwake } from "@/lib/wake";
import {
  arrowKeys,
  Button,
  Field,
  IconButton,
  Segmented,
  Sheet,
} from "@/components/ui";
import { Cases } from "./Cases";
import { Guide } from "./Guide";
import { Practice } from "./Practice";
import { Solver } from "./Solver";

const TABS = [
  { id: "guide", label: "Guía" },
  { id: "cases", label: "Casos" },
  { id: "practice", label: "Practicar" },
  { id: "solve", label: "Resolver" },
] as const;
type Tab = (typeof TABS)[number]["id"];

/** The learning side of the timer: the method, its cases, practice and guided solves with the camera. */
export function LearnApp() {
  const [learn, setLearn] = useState<Learn>(loadLearn);
  const [tab, setTab] = useState<Tab>("guide");
  const [only, setOnly] = useState<Case>();
  const [settings, setSettings] = useState(false);

  const change = (patch: Partial<Learn>) =>
    setLearn((l) => {
      const next = { ...l, ...patch };
      saveLearn(next);
      return next;
    });
  const go = (t: Tab, c?: Case) => {
    setOnly(c);
    setTab(t);
  };

  // Outside systems: the page theme (the timer's), the offline worker and the screen wake lock.
  useEffect(() => {
    document.documentElement.dataset.theme = load().settings.theme;
    if (process.env.NODE_ENV === "production") registerServiceWorker();
  }, []);
  const busy = tab === "practice" || tab === "solve";
  useEffect(() => keepAwake(busy), [busy]);

  const props = {
    learn,
    onLearn: change,
    onPractice: (c: Case) => go("practice", c),
  };
  return (
    <div
      className={`mx-auto min-h-dvh ${busy ? "max-w-app" : "max-w-6xl"} px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] lg:px-8`}
    >
      <header className="mb-8 flex h-12 items-center justify-between gap-1">
        <Link
          href="/"
          aria-label="Volver al timer"
          className="-ml-2 grid size-11 place-items-center rounded-full text-apagado transition hover:text-texto"
        >
          <svg
            viewBox="0 0 24 24"
            className="size-6"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.6}
            strokeLinecap="round"
            aria-hidden
          >
            <circle cx="12" cy="13.5" r="7.5" />
            <path d="M12 13.5V9.5M10 3h4" />
          </svg>
        </Link>
        <div role="tablist" aria-label="Aprender" className="flex text-sm">
          {TABS.map((t, i) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={t.id === tab}
              tabIndex={t.id === tab ? 0 : -1}
              onClick={() => go(t.id)}
              onKeyDown={(e) =>
                arrowKeys(e, i, TABS.length, (j) => go(TABS[j]!.id))
              }
              className="h-11 rounded-full px-3 text-apagado transition-colors hover:text-texto aria-selected:bg-mesa aria-selected:text-texto sm:px-4"
            >
              {t.label}
            </button>
          ))}
        </div>
        <IconButton
          label="Configuración"
          onClick={() => setSettings(true)}
          className="-mr-2"
        >
          <path d="M4 7h10m4 0h2M4 17h4m4 0h8" />
          <circle cx="16" cy="7" r="2" />
          <circle cx="10" cy="17" r="2" />
        </IconButton>
      </header>

      <main>
        {tab === "guide" && <Guide {...props} />}
        {tab === "cases" && <Cases {...props} />}
        {tab === "practice" && (
          <Practice
            key={only?.id ?? "all"}
            learn={learn}
            onLearn={change}
            only={only}
          />
        )}
        {tab === "solve" && <Solver learn={learn} onLearn={change} />}
      </main>

      <Sheet
        open={settings}
        onClose={() => setSettings(false)}
        title="Configuración"
      >
        <Field label="Dónde está la cámara">
          <Segmented
            label="Dónde está la cámara"
            value={learn.view}
            onChange={(view) => change({ view })}
            options={[
              { value: "facing", label: "Enfrente" },
              { value: "mine", label: "De mi lado" },
            ]}
          />
          <p className="text-sm leading-relaxed text-apagado">
            Enfrente: la webcam o la cámara de selfie, que ve la parte de atrás
            del cubo. De mi lado: un celu apoyado que mira el cubo igual que
            vos.
          </p>
        </Field>
        <Field label="Tu cubo">
          <Button
            variant="quiet"
            disabled={!learn.refs}
            className="disabled:opacity-40"
            onClick={() => {
              change({ refs: null });
              setSettings(false);
            }}
          >
            Volver a leer los colores
          </Button>
          <p className="text-sm leading-relaxed text-apagado">
            Hacelo si cambiaste de cubo o de luz y le cuesta seguirte.
          </p>
        </Field>
        <Field label="Casos nuevos por día">
          <Segmented
            label="Casos nuevos por día"
            value={learn.perDay}
            onChange={(perDay) => change({ perDay })}
            options={[2, 3, 5, 8].map((value) => ({
              value,
              label: String(value),
            }))}
          />
        </Field>
        <Field label="Privacidad">
          <p className="text-sm leading-relaxed text-apagado">
            La imagen se procesa acá, en tu dispositivo. No se guarda ni se
            manda a ningún lado.
          </p>
        </Field>
      </Sheet>
    </div>
  );
}
