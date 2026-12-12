"use client";
import { useEffect, useRef } from "react";
import { X } from "lucide-react";

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center md:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="backdrop-anim absolute inset-0 bg-ink/40" onClick={onClose} />
      <div
        ref={ref}
        className="sheet-anim relative max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-paper px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 md:rounded-3xl md:pb-6"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line md:hidden" />
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-heading text-xl font-bold">{title}</h2>
          <button onClick={onClose} aria-label="Fermer" className="rounded-full p-2 text-muted hover:bg-line/50">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Champ montant avec séparateur de milliers. */
export function MoneyInput({
  value,
  onChange,
  big,
  autoFocus,
  id,
}: {
  value: number | "";
  onChange: (v: number | "") => void;
  big?: boolean;
  autoFocus?: boolean;
  id?: string;
}) {
  const display = value === "" ? "" : new Intl.NumberFormat("fr-FR").format(value).replace(/ | /g, " ");
  return (
    <div className={`flex items-baseline gap-2 ${big ? "" : "field"}`}>
      <input
        id={id}
        inputMode="numeric"
        autoFocus={autoFocus}
        placeholder="0"
        value={display}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, "").slice(0, 12);
          onChange(digits ? Number(digits) : "");
        }}
        className={
          big
            ? "num w-full bg-transparent text-5xl font-bold outline-none placeholder:text-line"
            : "w-full bg-transparent outline-none num"
        }
      />
      <span className={big ? "text-lg font-semibold text-muted" : "text-sm text-muted"}>FCFA</span>
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="inline-flex rounded-full border border-line bg-surface p-1" role="radiogroup">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
            value === o.value ? "bg-ink text-paper" : "text-muted"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Empty({ icon, title, children }: { icon: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-3xl border border-dashed border-line px-6 py-10 text-center">
      <div className="text-4xl">{icon}</div>
      <p className="mt-3 font-heading text-lg font-bold">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-sm text-sm text-muted">{children}</div>}
    </div>
  );
}

export function ErrorNote({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{children}</p>;
}

export function Bar({ value, max, color }: { value: number; max: number; color?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  const over = max > 0 && value > max;
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-line/70">
      <div
        className="bar-anim h-full rounded-full"
        style={{ width: `${pct}%`, background: over ? "var(--danger)" : pct > 85 ? "var(--amber)" : color ?? "var(--forest)" }}
      />
    </div>
  );
}
