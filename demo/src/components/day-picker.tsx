import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { todayStr } from "@/lib/api";
import { addDays, fmtDate, relativeDay } from "@/lib/format";

export function DayPicker({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const rel = relativeDay(value, todayStr());

  return (
    <div role="group" aria-label={label} className="flex items-center gap-1">
      <Button type="button" variant="outline" size="icon-lg" aria-label="Previous day" onClick={() => onChange(addDays(value, -1))}>
        &lsaquo;
      </Button>
      <div className="min-w-36 px-3 text-center">
        <p className="font-semibold">{rel ?? fmtDate(value)}</p>
        <p className="text-sm text-muted-foreground">{rel ? fmtDate(value) : "\u00a0"}</p>
      </div>
      <Button type="button" variant="outline" size="icon-lg" aria-label="Next day" onClick={() => onChange(addDays(value, 1))}>
        &rsaquo;
      </Button>
      <button
        type="button"
        className="ml-3 text-sm underline underline-offset-4"
        onClick={() => {
          const el = ref.current;
          if (!el) return;
          if (typeof el.showPicker === "function") el.showPicker();
          else el.focus();
        }}
      >
        Pick a date
      </button>
      <input
        ref={ref}
        type="date"
        tabIndex={-1}
        aria-label={`${label}: pick a date`}
        className="sr-only"
        value={value}
        onChange={(e) => {
          if (e.target.value) onChange(e.target.value);
        }}
      />
    </div>
  );
}