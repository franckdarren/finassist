"use client";
import type { Category, Transaction } from "@/db/schema";
import { fcfa } from "@/lib/format";
import { useShell } from "./app-shell";

export function TxRow({ t, cat }: { t: Transaction; cat?: Category }) {
  const { openAdd } = useShell();
  return (
    <li>
      <button onClick={() => openAdd({ edit: t })} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-paper/60">
        <span
          className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-lg"
          style={{ background: `color-mix(in oklab, ${cat?.color ?? "#94a3b8"} 16%, transparent)` }}
        >
          {cat?.icon ?? "❔"}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{t.note || cat?.name || "Sans catégorie"}</span>
          <span className="block truncate text-xs text-muted">
            {t.note ? cat?.name ?? "Sans catégorie" : ""}
            {t.note && t.paymentMethod ? " · " : ""}
            {t.paymentMethod}
          </span>
        </span>
        <span className={`num shrink-0 font-bold ${t.type === "income" ? "text-forest" : ""}`}>
          {t.type === "income" ? "+" : "−"}
          {fcfa(t.amount)}
        </span>
      </button>
    </li>
  );
}
