import { useState, useSyncExternalStore } from "react";
import {
  canPrompt,
  isIos,
  isStandalone,
  promptInstall,
  subscribeInstall,
} from "@/lib/install";
import { Button } from "./ui";

/** Android/Chrome open their installer; iPhone has no API, so it shows the two Safari steps. */
export function InstallButton() {
  const prompt = useSyncExternalStore(subscribeInstall, canPrompt, () => false);
  const [help, setHelp] = useState(false);

  if (isStandalone())
    return (
      <p className="text-sm text-apagado">Ya la tenés instalada como app.</p>
    );

  const ios = isIos(
    navigator.userAgent,
    navigator.platform,
    navigator.maxTouchPoints,
  );

  return (
    <div className="flex flex-col gap-3">
      <Button
        variant="quiet"
        aria-expanded={prompt ? undefined : help}
        onClick={() => (prompt ? void promptInstall() : setHelp(!help))}
      >
        Instalar como app
      </Button>
      {help && !prompt && (
        <p className="text-sm leading-relaxed text-apagado">
          {ios
            ? "En Safari tocá Compartir y después «Agregar a inicio». Se abre a pantalla completa y anda sin internet."
            : "Abrí el menú del navegador y elegí «Instalar app» o «Agregar a la pantalla de inicio»."}
        </p>
      )}
    </div>
  );
}
