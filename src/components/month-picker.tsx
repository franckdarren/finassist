"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { monthLabel, monthRange, rangeLabel, shiftMonth } from "@/lib/format";

/** `current` : période en cours (on ne navigue pas dans le futur). `startDay` > 1 : affiche les dates de la période. */
export function MonthPicker({
  value,
  onChange,
  current,
  startDay = 1,
}: {
  value: string;
  onChange: (m: string) => void;
  current: string;
  startDay?: number;
}) {
  const isCurrent = value >= current;
  const { from, to } = monthRange(value, startDay);
  return (
    <div className="inline-flex items-center gap-1 rounded-full border border-line bg-surface p-1">
      <button className="rounded-full p-1.5 hover:bg-line/50" aria-label="Mois précédent" onClick={() => onChange(shiftMonth(value, -1))}>
        <ChevronLeft size={18} />
      </button>
      <span className="min-w-32 text-center leading-tight">
        <span className="block text-sm font-semibold capitalize">{monthLabel(value)}</span>
        {startDay > 1 && <span className="block text-[11px] text-muted">{rangeLabel(from, to)}</span>}
      </span>
      <button
        className="rounded-full p-1.5 hover:bg-line/50 disabled:opacity-30"
        aria-label="Mois suivant"
        disabled={isCurrent}
        onClick={() => onChange(shiftMonth(value, 1))}
      >
        <ChevronRight size={18} />
      </button>
    </div>
  );
}
