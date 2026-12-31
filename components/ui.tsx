import Link from "next/link";
import {
  useState,
  type ButtonHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from "react";

/** Arrow keys move between the items of a tablist or radiogroup and select the one they land on. */
export function arrowKeys(
  e: KeyboardEvent<HTMLButtonElement>,
  index: number,
  count: number,
  select: (i: number) => void,
) {
  const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
  if (!step) return;
  e.preventDefault();
  const i = (index + step + count) % count;
  select(i);
  // Siblings of the same role only: the row may hold other elements (the tab pill).
  const role = e.currentTarget.getAttribute("role") ?? "";
  e.currentTarget.parentElement
    ?.querySelectorAll<HTMLElement>(`:scope > [role="${role}"]`)
    [i]?.focus();
}

/** Calls `onResize` once `el` is laid out and whenever it changes size; returns the cleanup for a ref callback. */
export function observeSize(el: HTMLElement, onResize: () => void) {
  const ro = new ResizeObserver(onResize);
  ro.observe(el);
  return () => ro.disconnect();
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "quiet";
};

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonProps) {
  const look =
    variant === "primary"
      ? "bg-texto text-fondo enabled:hover:shadow-[0_6px_20px_-6px_var(--texto)]"
      : "border border-veta text-texto enabled:hover:border-apagado enabled:hover:bg-veta/40";
  return (
    <button
      type="button"
      className={`h-13 rounded-2xl px-6 text-base font-semibold transition duration-150 enabled:hover:-translate-y-0.5 enabled:active:translate-y-0 enabled:active:scale-[0.97] disabled:opacity-40 ${look} ${className}`}
      {...props}
    />
  );
}

/** A round 44px button holding a line icon drawn in a 24-unit box; `label` is its accessible name. */
const ICON =
  "grid size-11 place-items-center rounded-full text-apagado transition hover:bg-veta/50 hover:text-texto active:scale-90";

const Icon = ({ children }: { children: ReactNode }) => (
  <svg
    viewBox="0 0 24 24"
    className="size-6"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.6}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    {children}
  </svg>
);

export function IconButton({
  label,
  onClick,
  className = "",
  children,
}: {
  label: string;
  onClick: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`${ICON} ${className}`}
    >
      <Icon>{children}</Icon>
    </button>
  );
}

/** The same button when it goes to another page. */
export function IconLink({
  label,
  href,
  className = "",
  children,
}: {
  label: string;
  href: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} aria-label={label} className={`${ICON} ${className}`}>
      <Icon>{children}</Icon>
    </Link>
  );
}

type Option<T> = { value: T; label: string };

/** A row of mutually exclusive choices, read by screen readers as a radio group. */
export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly Option<T>[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="flex rounded-2xl bg-fondo p-1"
    >
      {options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          tabIndex={o.value === value ? 0 : -1}
          onClick={() => onChange(o.value)}
          onKeyDown={(e) =>
            arrowKeys(e, i, options.length, (j) => {
              const next = options[j];
              if (next) onChange(next.value);
            })
          }
          className="h-11 flex-1 rounded-xl text-sm font-medium text-apagado transition hover:text-texto active:scale-[0.97] aria-checked:bg-mesa aria-checked:text-texto aria-checked:shadow-[0_1px_0_var(--veta)]"
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="group flex min-h-14 w-full items-center justify-between gap-4 text-left"
    >
      <span className="flex flex-col">
        <span>{label}</span>
        {hint && <span className="text-sm text-apagado">{hint}</span>}
      </span>
      <span className="relative h-7 w-12 shrink-0 rounded-full bg-veta transition-colors group-aria-checked:bg-acento">
        <span className="absolute top-1 left-1 size-5 rounded-full bg-texto transition-transform group-aria-checked:translate-x-5 group-aria-checked:bg-fondo" />
      </span>
    </button>
  );
}

/** How long a sheet takes to slide up or down: the transition of dialog.sheet in globals.css. */
const SLIDE_MS = 420;

/**
 * Bottom sheet on the native dialog: focus trap, Esc and the back gesture come for free.
 * Mounted while open and while it slides down; `closedby="any"` closes it on a tap outside where
 * the browser supports it.
 */
export function Sheet({
  open,
  onClose,
  title,
  fixedHeight = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Always at full height, so it keeps one size whatever it shows. */
  fixedHeight?: boolean;
  children: ReactNode;
}) {
  // Stays mounted after `open` turns false, so the sheet can slide down before it goes,
  // showing what it showed when it closed (a restart must not redraw it on the way out).
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState({ title, children });
  if (open && !mounted) setMounted(true);
  if (open && (shown.title !== title || shown.children !== children))
    setShown({ title, children });
  if (!mounted) return null;
  return (
    <dialog
      ref={(d) => {
        if (!d) return;
        if (open) {
          if (!d.open) d.showModal();
          return;
        }
        if (d.open) d.close();
        const t = setTimeout(() => setMounted(false), SLIDE_MS);
        return () => clearTimeout(t);
      }}
      className="sheet"
      aria-label={shown.title}
      inert={!open}
      onClose={onClose}
      {...{ closedby: "any" }}
    >
      <div
        className={`flex ${fixedHeight ? "h-[90dvh]" : "max-h-[90dvh]"} flex-col pb-[env(safe-area-inset-bottom)]`}
      >
        <div className="flex items-center justify-between px-6 pt-5 pb-3">
          <h2 className="font-display text-2xl">{shown.title}</h2>
          <IconButton label="Cerrar" onClick={onClose} className="-mr-3">
            <path d="M6 6l12 12M18 6L6 18" />
          </IconButton>
        </div>
        <div
          data-sheet-scroll
          className="overflow-x-clip overflow-y-auto overscroll-contain px-6 pb-8"
        >
          {shown.children}
        </div>
      </div>
    </dialog>
  );
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3 border-t border-veta py-5 first:border-t-0 first:pt-1">
      <h3 className="text-sm text-apagado">{label}</h3>
      {children}
    </section>
  );
}
