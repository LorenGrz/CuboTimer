import { HOLDS, THEMES, type Settings as S } from "@/lib/storage";
import { InstallButton } from "./InstallButton";
import { Field, Segmented, Switch } from "./ui";

const holds = HOLDS.map((value) => ({ value, label: `${value / 1000} s` }));
const themes = THEMES.map((value) => ({
  value,
  label: value[0]!.toUpperCase() + value.slice(1),
}));

/** Labels only, no explanations: every option says what it is. */
export function Settings({
  settings,
  onChange,
}: {
  settings: S;
  onChange: (patch: Partial<S>) => void;
}) {
  return (
    <div className="flex flex-col">
      <Field label="Mantener apretado">
        <Segmented
          label="Mantener apretado"
          options={holds}
          value={settings.hold}
          onChange={(hold) => onChange({ hold })}
        />
      </Field>
      <Field label="Tema">
        <Segmented
          label="Tema"
          options={themes}
          value={settings.theme}
          onChange={(theme) => onChange({ theme })}
        />
      </Field>
      <Field label="Decimales">
        <Segmented
          label="Decimales"
          options={[
            { value: 2, label: "0.00" },
            { value: 3, label: "0.000" },
          ]}
          value={settings.decimals}
          onChange={(decimals) => onChange({ decimals })}
        />
      </Field>
      <section className="flex flex-col border-t border-veta py-2">
        <Switch
          label="Inspección 15 s"
          checked={settings.inspection}
          onChange={(inspection) => onChange({ inspection })}
        />
        <Switch
          label="Tiempo visible al correr"
          checked={settings.showRunning}
          onChange={(showRunning) => onChange({ showRunning })}
        />
        <Switch
          label="Sonido"
          checked={settings.sound}
          onChange={(sound) => onChange({ sound })}
        />
        <Switch
          label="Vibración"
          checked={settings.vibrate}
          onChange={(vibrate) => onChange({ vibrate })}
        />
      </section>
      <section className="border-t border-veta pt-5">
        <InstallButton />
      </section>
    </div>
  );
}
