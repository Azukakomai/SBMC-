import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { DayPicker } from "@/components/day-picker";
import { api, todayStr, type MenuItem, type PlanResponse } from "@/lib/api";
import { fmtDate, pct, plural, relativeDay } from "@/lib/format";
import { dateClass, numberClass } from "@/lib/ui";

interface Row {
  produced: number | "";
  sold: number | "";
  soldOut: boolean;
  time: string;
}

interface LogRow {
  menu_item_id: number;
  date: string;
  produced: number;
  sold: number;
  leftover: number;
  sold_out_flag: boolean;
  sold_out_time: string | null;
}

const toNum = (v: string): number | "" => (v === "" ? "" : Math.max(0, Math.floor(Number(v)) || 0));

export function LogToday() {
  const [date, setDate] = useState(todayStr());
  const [items, setItems] = useState<MenuItem[]>([]);
  const [rows, setRows] = useState<Record<number, Row>>({});
  const [planned, setPlanned] = useState<Record<number, number>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    Promise.allSettled([
      api<MenuItem[]>("/menu"),
      api<LogRow[]>(`/logs?date_from=${date}&date_to=${date}`),
      api<PlanResponse & { approved?: boolean }>("/plan/" + date),
    ]).then(([m, l, p]) => {
      if (!alive) return;
      const dishes = m.status === "fulfilled" && Array.isArray(m.value) ? m.value : [];
      const logs = l.status === "fulfilled" && Array.isArray(l.value) ? l.value.filter((r) => r.date === date) : [];
      const plan = p.status === "fulfilled" ? p.value : null;
      const plannedQty: Record<number, number> = {};
      const approvedQty = new Map<number, number>();
      if (plan && Array.isArray(plan.cards)) {
        plan.cards.forEach((c) => {
          const q = c.final_qty ?? c.recommended;
          if (q > 0) plannedQty[c.menu_item_id] = q;
          if (plan.approved) approvedQty.set(c.menu_item_id, q);
        });
      }
      const next: Record<number, Row> = {};
      dishes.forEach((d) => {
        const existing = logs.find((r) => r.menu_item_id === d.id);
        next[d.id] = existing
          ? { produced: existing.produced, sold: existing.sold, soldOut: existing.sold_out_flag, time: (existing.sold_out_time ?? "").slice(0, 5) }
          : { produced: approvedQty.get(d.id) ?? "", sold: "", soldOut: false, time: "" };
      });
      setItems(dishes);
      setRows(next);
      setPlanned(plannedQty);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [date]);

  const set = (id: number, patch: Partial<Row>) => {
    setRows((r) => ({ ...r, [id]: { ...r[id], ...patch } }));
    setResult(null);
  };

  const issue = (id: number): string | null => {
    const r = rows[id];
    if (!r || r.produced === "" || r.sold === "") return null;
    return Number(r.sold) > Number(r.produced) ? "Sold is more than cooked. Check both numbers." : null;
  };
  const ready = items.filter((d) => rows[d.id] && rows[d.id].produced !== "" && rows[d.id].sold !== "");
  const anyIssue = items.some((d) => issue(d.id));
  const canSubmit = ready.length > 0 && !anyIssue && !busy;
  const rel = relativeDay(date, todayStr());

  const cooked = ready.reduce((s, d) => s + Number(rows[d.id].produced), 0);
  const sold = ready.reduce((s, d) => s + Number(rows[d.id].sold), 0);
  const left = cooked - sold;

  async function submit() {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const entries = ready.map((d) => {
        const r = rows[d.id];
        const produced = Number(r.produced);
        const soldQty = Number(r.sold);
        return {
          menu_item_id: d.id,
          produced,
          sold: soldQty,
          leftover: produced - soldQty,
          sold_out_flag: r.soldOut,
          sold_out_time: r.soldOut && r.time ? r.time : null,
        };
      });
      const res = await api<{ saved: number; warnings: { message: string }[] }>("/logs", {
        method: "POST",
        body: { date, entries },
      });
      const warn = res.warnings?.length ? ` ${res.warnings.map((w) => w.message).join(" ")}` : "";
      setResult(`Saved ${plural(res.saved, "dish", "dishes")}. Left over: ${left} of ${cooked} portions${cooked ? ` (${pct(left / cooked)})` : ""}.${warn}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the log.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-wrap items-start justify-between gap-6">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">{rel ? `${rel}'s log` : `Log for ${fmtDate(date)}`}</h1>
          <p className="mt-1 max-w-prose text-sm text-muted-foreground">
            Enter what you cooked and what you sold. Left over is worked out for you.
          </p>
        </div>
        <DayPicker
          label="Service date"
          value={date}
          onChange={(v) => {
            setLoading(true);
            setResult(null);
            setDate(v);
          }}
        />
      </header>

      {loading && <p className="text-muted-foreground">Loading…</p>}
      {!loading && items.length === 0 && (
        <p className="max-w-prose text-muted-foreground">No dishes yet. Add them in Menu first.</p>
      )}

      {items.length > 0 && (
        <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_320px]">
          <ul className="divide-y divide-border self-start border-y border-border">
            {items.map((d) => {
              const r = rows[d.id] ?? { produced: "", sold: "", soldOut: false, time: "" };
              const problem = issue(d.id);
              const leftHere = r.produced !== "" && r.sold !== "" && !problem ? Number(r.produced) - Number(r.sold) : null;
              const plannedHere = planned[d.id];
              return (
                <li key={d.id} className="py-5">
                  <h2 className="text-lg font-semibold">{d.name}</h2>
                  <div className="mt-3 grid max-w-xl grid-cols-3 gap-4">
                    <div>
                      <label htmlFor={`produced-${d.id}`} className="text-sm text-muted-foreground">Cooked</label>
                      <input
                        id={`produced-${d.id}`}
                        type="number"
                        inputMode="numeric"
                        min={0}
                        step={1}
                        className={`${numberClass} mt-1`}
                        value={r.produced}
                        onChange={(e) => set(d.id, { produced: toNum(e.target.value) })}
                      />
                      {plannedHere !== undefined && <p className="mt-1 text-xs text-muted-foreground">Plan: {plannedHere}</p>}
                    </div>
                    <div>
                      <label htmlFor={`sold-${d.id}`} className="text-sm text-muted-foreground">Sold</label>
                      <input
                        id={`sold-${d.id}`}
                        type="number"
                        inputMode="numeric"
                        min={0}
                        step={1}
                        className={`${numberClass} mt-1`}
                        value={r.sold}
                        onChange={(e) => set(d.id, { sold: toNum(e.target.value) })}
                      />
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Left over</p>
                      <output aria-label={`Left over of ${d.name}`} className="mt-1 flex h-12 items-center rounded-lg bg-muted px-3 text-lg tabular-nums">
                        {leftHere === null ? "–" : leftHere}
                      </output>
                      {leftHere !== null && Number(r.produced) > 0 && (
                        <p className="mt-1 text-xs text-muted-foreground">{pct(leftHere / Number(r.produced))} of cooked</p>
                      )}
                    </div>
                  </div>

                  {problem && <p role="alert" className="mt-2 text-sm text-destructive">{problem}</p>}

                  <label className="mt-3 flex min-h-11 items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      className="size-5 accent-primary"
                      checked={r.soldOut}
                      onChange={(e) => set(d.id, { soldOut: e.target.checked })}
                    />
                    Sold out before closing
                  </label>
                  {r.soldOut && (
                    <div className="mt-1">
                      <label htmlFor={`time-${d.id}`} className="text-sm text-muted-foreground">Sold out at</label>
                      <input
                        id={`time-${d.id}`}
                        type="time"
                        className={`${dateClass} mt-1 block`}
                        value={r.time}
                        onChange={(e) => set(d.id, { time: e.target.value })}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          <aside aria-label="Summary" className="flex flex-col gap-4 rounded-lg bg-card p-5 xl:sticky xl:top-6 xl:self-start">
            <h2 className="text-lg font-semibold">So far</h2>
            <dl className="grid grid-cols-3 gap-4">
              <div>
                <dt className="text-sm text-muted-foreground">Cooked</dt>
                <dd className="mt-1 text-2xl font-bold tabular-nums">{ready.length ? cooked : "–"}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Sold</dt>
                <dd className="mt-1 text-2xl font-bold tabular-nums">{ready.length ? sold : "–"}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Left over</dt>
                <dd className="mt-1 text-2xl font-bold tabular-nums">{ready.length && !anyIssue ? left : "–"}</dd>
              </div>
            </dl>
            <p className="text-sm tabular-nums text-muted-foreground">
              {ready.length && !anyIssue && cooked > 0
                ? `${pct(left / cooked)} of what you cooked was left over.`
                : "Fill in cooked and sold to see your leftover rate."}
            </p>

            <Button size="lg" className="w-full" onClick={() => void submit()} disabled={!canSubmit}>
              {busy ? "Saving…" : "Save log"}
            </Button>
            {ready.length === 0 && <p className="text-sm text-muted-foreground">Enter cooked and sold for at least one dish.</p>}
            {ready.length > 0 && ready.length < items.length && (
              <p className="text-sm text-muted-foreground">
                {plural(items.length - ready.length, "dish", "dishes")} left blank will not be counted.
              </p>
            )}
            {result && <p aria-live="polite" className="text-sm">{result}</p>}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          </aside>
        </div>
      )}
    </div>
  );
}