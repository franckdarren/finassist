"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { currentMonth, monthLabel, shiftMonth } from "@/lib/format";

export function MonthPicker({ value, onChange }: { value: string; onChange: (m: string) => void }) {
  const isCurrent = value >= currentMonth();
  return (
    <div className="inline-flex items-center gap-1 rounded-full border border-line bg-surface p-1">
      <button className="rounded-full p-1.5 hover:bg-line/50" aria-label="Mois précédent" onClick={() => onChange(shiftMonth(value, -1))}>
        <ChevronLeft size={18} />
      </button>
      <span className="min-w-32 text-center text-sm font-semibold capitalize">{monthLabel(value)}</span>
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
