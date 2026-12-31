"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Case } from "@/lib/learn/cases";
import {
  allCases,
  loadLearn,
  saveLearn,
  type Learn,
} from "@/lib/learn/progress";
import { Watcher } from "@/lib/learn/watcher";
import { registerServiceWorker } from "@/lib/install";
import { load } from "@/lib/storage";
import { keepAwake } from "@/lib/wake";
import { Button, Field, IconButton, Segmented, Sheet } from "@/components/ui";
import { Camera } from "./Camera";
import { Study } from "./Cases";
import { Guide } from "./Guide";
import { Practice } from "./Practice";
import { Solver } from "./Solver";
import { CAMERA_ID } from "./Fly";
import { Bar } from "./Status";
import { goTo, useHash } from "./useHash";
import { WatcherProvider } from "./useWatcher";

/** What there is under each tab: the second one has the list and what goes with it. */
const TABS = [
  { value: "practicar", label: "Practicar" },
  { value: "estudiar", label: "Estudiar" },
] as const;
const SECTIONS = ["practicar", "estudiar", "repasar", "guia"] as const;

/**
 * The learning side of the timer. Practising, on one screen: the camera on the left and on the right how far the cube
 * in it is and what comes next. Studying: every case of the four phases.
 */
export function LearnApp() {
  const [learn, setLearn] = useState<Learn>(loadLearn);
  const [watcher] = useState(() => new Watcher());
  const [settings, setSettings] = useState(false);
  const [section, item, id, side] = useHash();
  const tab = SECTIONS.find((s) => s === section) ?? "practicar";
  const only =
    tab === "repasar" ? allCases().find((c) => c.id === item) : undefined;

  const change = (patch: Partial<Learn>) =>
    setLearn((l) => {
      const next = { ...l, ...patch };
      saveLearn(next);
      return next;
    });
  const solve = () => goTo("practicar");

  // Outside systems: the page theme (the timer's), the offline worker and the screen wake lock.
  useEffect(() => {
    document.documentElement.dataset.theme = load().settings.theme;
    if (process.env.NODE_ENV === "production") registerServiceWorker();
  }, []);
  useEffect(() => keepAwake(true), []);
  const props = {
    learn,
    onLearn: change,
    onPractice: (c: Case) => goTo("repasar", c.id),
  };
  return (
    <WatcherProvider value={watcher}>
      <div className="mx-auto flex min-h-dvh max-w-app flex-col px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] lg:h-dvh lg:px-8">
        <header className="mb-3 flex h-12 shrink-0 items-center justify-between gap-1">
          <Link
            href="/"
            aria-label="Volver al timer"
            className="-ml-2 grid size-11 place-items-center rounded-full text-apagado transition hover:bg-veta/50 hover:text-texto active:scale-90"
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
          <div className="w-full max-w-72">
            <Segmented
              label="Sección"
              value={tab === "practicar" ? tab : "estudiar"}
              onChange={(v) => goTo(v)}
              options={TABS}
            />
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

        <main
          className={`grid min-h-0 flex-1 gap-5 lg:gap-8 ${tab === "estudiar" ? "" : "lg:grid-cols-2"}`}
        >
          {/* The list needs no camera: it is off there. */}
          {tab !== "estudiar" && (
            <div className="min-h-0">
              <Camera key={learn.view} view={learn.view} id={CAMERA_ID} />
            </div>
          )}
          <div
            key={tab}
            className="rise flex min-h-0 min-w-0 flex-col gap-5 overflow-x-hidden overflow-y-auto"
          >
            {tab === "practicar" && (
              <>
                <Bar />
                <div className="flex min-h-0 flex-1 flex-col">
                  <Solver />
                </div>
              </>
            )}
            {tab === "estudiar" && (
              <Study {...props} set={item} id={id} side={side} />
            )}
            {tab === "repasar" && (
              <Practice
                key={only?.id ?? "all"}
                learn={learn}
                onLearn={change}
                only={only}
                onSolve={solve}
              />
            )}
            {tab === "guia" && (
              <Guide
                {...props}
                onSolve={solve}
                lesson={item}
                onLesson={(id) => {
                  if (id) goTo("guia", id);
                  else goTo("guia");
                }}
              />
            )}
          </div>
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
              Enfrente: la webcam o la cámara de selfie, que ve la parte de
              atrás del cubo. De mi lado: un celu apoyado que mira el cubo igual
              que vos.
            </p>
          </Field>
          <Field label="Tu cubo">
            <Button
              variant="quiet"
              onClick={() => {
                watcher.forget();
                setSettings(false);
              }}
            >
              Leer el cubo de nuevo
            </Button>
            <p className="text-sm leading-relaxed text-apagado">
              Hacelo si se quedó con un caso que ya no es.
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
    </WatcherProvider>
  );
}
