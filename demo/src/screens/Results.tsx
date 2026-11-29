import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { TrendChart } from "@/components/trend-chart";
import {
  api, daysAgo, downloadWithAuth, fmt, todayStr,
  type DishStat, type ResultsSummary, type TimePoint,
} from "@/lib/api";
import { fmtDate, pct, plural } from "@/lib/format";

const RANGES = [7, 14, 30] as const;

export function Results() {
  const [days, setDays] = useState<(typeof RANGES)[number]>(7);
  const [sum, setSum] = useState<ResultsSummary | null>(null);
  const [ts, setTs] = useState<TimePoint[]>([]);
  const [dishes, setDishes] = useState<DishStat[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const to = todayStr();
  const from = daysAgo(days - 1);

  useEffect(() => {
    let alive = true;
    Promise.allSettled([
      api<ResultsSummary>(`/results/summary?date_from=${from}&date_to=${to}`),
      api<TimePoint[]>(`/results/leftover-timeseries?date_from=${from}&date_to=${to}`),
      api<DishStat[]>(`/results/by-dish?date_from=${from}&date_to=${to}`),
    ]).then(([s, t, d]) => {
      if (!alive) return;
      setSum(s.status === "fulfilled" ? s.value : null);
      setTs(t.status === "fulfilled" && Array.isArray(t.value) ? t.value : []);
      setDishes(d.status === "fulfilled" && Array.isArray(d.value) ? d.value : []);
      setError(s.status === "rejected" ? (s.reason instanceof Error ? s.reason.message : "Could not load results.") : null);
      setLoaded(true);
    });
    return () => {
      alive = false;
    };
  }, [from, to]);

  const stats = sum && sum.total_produced > 0 ? sum : null;
  const cur = sum?.currency || "Rp";
  const base = sum?.baseline_leftover_pct ?? null;
  const avoided = sum?.estimated_cost_avoided ?? 0;
  const points = ts.map((t) => ({ date: t.date, value: t.leftover_pct }));
  const worst = dishes[0];

  return (
    <div className="flex flex-col gap-10">
      <header className="flex flex-wrap items-start justify-between gap-6">
        <div>
          <h1 className="text-2xl font-bold">Results</h1>
          <p className="mt-1 text-sm text-muted-foreground">{fmtDate(from)} to {fmtDate(to)}</p>
        </div>
        <div role="group" aria-label="Period" className="inline-flex rounded-lg bg-muted p-1">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={days === r}
              onClick={() => {
                setLoaded(false);
                setDays(r);
              }}
              className={"h-10 rounded-md px-4 text-sm " + (days === r ? "bg-card font-semibold" : "text-muted-foreground hover:text-foreground")}
            >
              {r} days
            </button>
          ))}
        </div>
      </header>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {!loaded && <p className="text-muted-foreground">Loading…</p>}

      {loaded && !stats && (
        <p className="max-w-prose text-muted-foreground">
          Nothing logged in this period. Log a day of service and the results appear here.
        </p>
      )}

      {stats && (
        <>
          <section aria-label="Summary" className="flex max-w-prose flex-col gap-2">
            <p className="text-xl">
              {pct(stats.leftover_pct)} of what you cooked was left over: {stats.total_leftover} of {stats.total_produced} portions.
            </p>
            {base != null ? (
              <p className="text-muted-foreground">
                Your baseline was {pct(base)}.
                {avoided > 0
                  ? ` Since then you avoided about ${fmt(avoided, cur)} of ingredients.`
                  : " You have not beaten it yet."}
              </p>
            ) : (
              <p className="text-muted-foreground">The saving appears once there are at least 3 logged days to use as a baseline.</p>
            )}
          </section>

          <section aria-label="Key numbers" className="grid grid-cols-2 gap-x-8 gap-y-6 rounded-lg bg-card p-5 lg:grid-cols-4">
            <div>
              <p className="text-sm text-muted-foreground">Cooked</p>
              <p className="mt-1 text-3xl font-bold tabular-nums">{stats.total_produced}</p>
              <p className="mt-1 text-sm text-muted-foreground">portions</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Sold</p>
              <p className="mt-1 text-3xl font-bold tabular-nums">{stats.total_sold}</p>
              <p className="mt-1 text-sm text-muted-foreground">portions</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Wasted</p>
              <p className="mt-1 text-3xl font-bold tabular-nums">{fmt(stats.waste_cost, cur)}</p>
              <p className="mt-1 text-sm text-muted-foreground">ingredient cost of leftovers</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Sold out</p>
              <p className="mt-1 text-3xl font-bold tabular-nums">{plural(stats.stockouts, "time")}</p>
              <p className="mt-1 text-sm text-muted-foreground">{Math.round(stats.completeness_pct * 100)}% of days logged</p>
            </div>
          </section>

          <section aria-label="Leftover by day">
            <h2 className="text-lg font-semibold">Leftover by day</h2>
            <div className="mt-3 max-w-3xl">
              {points.length >= 2 ? (
                <TrendChart points={points} baseline={base} />
              ) : (
                <div className="grid h-40 place-items-center rounded-lg bg-muted/60 px-6 text-center text-sm text-muted-foreground">
                  The daily trend appears once two days are logged.
                </div>
              )}
            </div>
          </section>

          {dishes.length > 0 && (
            <section aria-label="By dish">
              <h2 className="text-lg font-semibold">By dish</h2>
              {worst && worst.total_leftover > 0 && (
                <p className="mt-1 text-sm text-muted-foreground">
                  Most left over: {worst.menu_item_name}, {plural(worst.total_leftover, "portion")} ({fmt(worst.waste_cost, cur)} of ingredients).
                </p>
              )}
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-96 text-sm">
                  <thead>
                    <tr className="text-left text-muted-foreground">
                      <th className="py-2 pr-4 font-normal">Dish</th>
                      <th className="px-4 py-2 text-right font-normal">Cooked</th>
                      <th className="px-4 py-2 text-right font-normal">Left over</th>
                      <th className="px-4 py-2 text-right font-normal">Share</th>
                      <th className="py-2 pl-4 text-right font-normal">Ingredient cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border border-y border-border">
                    {dishes.map((d) => (
                      <tr key={d.menu_item_id}>
                        <td className="py-3 pr-4 font-medium">{d.menu_item_name}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{d.total_produced}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{d.total_leftover}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{pct(d.leftover_pct, 0)}</td>
                        <td className="py-3 pl-4 text-right tabular-nums">{fmt(d.waste_cost, cur)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <div className="flex flex-wrap gap-3">
            <Button variant="outline" onClick={() => void downloadWithAuth(`/results/export.csv?date_from=${from}&date_to=${to}`, "dapurpresisi_report.csv")}>
              Download CSV
            </Button>
            <Button variant="outline" onClick={() => void downloadWithAuth(`/results/export.pdf?date_from=${from}&date_to=${to}`, "dapurpresisi_report.pdf")}>
              Download PDF
            </Button>
          </div>
        </>
      )}
    </div>
  );
}