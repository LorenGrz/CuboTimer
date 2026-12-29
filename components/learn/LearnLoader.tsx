"use client";

import dynamic from "next/dynamic";

// Client-only: it reads localStorage on its first render.
export const LearnLoader = dynamic(
  () => import("./LearnApp").then((m) => m.LearnApp),
  { ssr: false },
);
