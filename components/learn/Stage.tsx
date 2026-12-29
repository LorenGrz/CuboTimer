import type { ReactNode } from "react";

/** Half the screen for the camera, on the right; what to do on the left. On a phone the camera goes on top. */
export function Stage({
  camera,
  children,
}: {
  camera: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-6 sm:grid-cols-2 sm:items-start sm:gap-8">
      <div className="flex flex-col gap-5 max-sm:order-2">{children}</div>
      <div className="flex flex-col gap-3 sm:sticky sm:top-4">{camera}</div>
    </div>
  );
}
