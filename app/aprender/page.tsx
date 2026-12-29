import type { Metadata } from "next";
import { LearnLoader } from "@/components/learn/LearnLoader";

export const metadata: Metadata = {
  title: "Aprender Fridrich · CuboTimer",
  description:
    "Fridrich de la cruz a competir: los casos de F2L, OLL y PLL, práctica y resolución guiada con la cámara.",
};

export default function Learn() {
  return <LearnLoader />;
}
