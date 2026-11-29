import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Status } from "@/components/status";
import { TrendChart } from "@/components/trend-chart";
import {
  api, clearDemoData, daysAgo, fmt, todayStr, tomorrowStr,
  type DayStatus, type DishStat, type MenuItem, type PlanResponse, type ResultsSummary, type TimePoint,
} from "@/lib/api";
import { fmtDate, pct, plural } from "@/lib/format";
import { getOverview } from "@/lib/ingredients";

type PlanData = PlanResponse & { approved?: boolean };

interface Attention {
  id: string;
  text: string;
  action: string;
  to: string;
}

function Kpi({ label, value, caption, empty }: { label: string; value: string; caption: string; empty: boolean }) {
  return (
    <div>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={empty ? "mt-1 text-lg font-medium text-muted-foreground" : "mt-1 text-3xl font-bold tabular-nums"}>{value}</p>
      <p className="mt-1 text-sm text-muted-foreground">{caption}</p>
    </div>
  );
}

function deltaLine(stats: ResultsSummary, base: number | null): string {
  if (base == null) return "Needs 3 logged days for a baseline to compare with.";
  const d = (stats.leftover_pct - base) * 100;
  if (Math.abs(d) < 0.05) return `Same as your baseline of ${pct(base)}.`;
  return `${Math.abs(d).toFixed(1)} points ${d < 0 ? "below" : "above"} your baseline of ${pct(base)}.`;
}

export function Dashboard({ nav }: { nav: (s: string) => void }) {
  const [sum, setSum] = useState<ResultsSummary | null>(null);
  const [status, setStatus] = useState<DayStatus | null>(null);
  const [dishCount, setDishCount] = useState<number | null>(null);
  const [noRecipe, setNoRecipe] = useState(0);
  const [ts, setTs] = useState<TimePoint[]>([]);
  const [dishes, setDishes] = useState<DishStat[]>([]);
  const [plan, setPlan] = useState<PlanData | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    Promise.allSettled([
      api<ResultsSummary>(`/results/summary?date_from=${daysAgo(6)}&date_to=${todayStr()}`),
      api<DayStatus>("/status"),
      api<MenuItem[]>("/menu"),
      api<TimePoint[]>(`/results/leftover-timeseries?date_from=${daysAgo(13)}&date_to=${todayStr()}`),
      api<DishStat[]>(`/results/by-dish?date_from=${daysAgo(6)}&date_to=${todayStr()}`),
      api<PlanData>("/plan/" + tomorrowStr()),
      getOverview(),
    ]).then(([s, d, m, t, b, p, o]) => {
      if (!alive) return;
      if (s.status === "fulfilled") setSum(s.value);
      if (d.status === "fulfilled") setStatus(d.value);
      if (m.status === "fulfilled") setDishCount(Array.isArray(m.value) ? m.value.length : 0);
      if (t.status === "fulfilled" && Array.isArray(t.value)) setTs(t.value);
      if (b.status === "fulfilled" && Array.isArray(b.value)) setDishes(b.value);
      if (p.status === "fulfilled") setPlan(p.value);
      if (o.status === "fulfilled" && Array.isArray(o.value?.dishes)) {
        setNoRecipe(o.value.dishes.filter((x) => x.ingredient_count === 0).length);
      }
      setLoaded(true);
    });
    return () => {
      alive = false;
    };
  }, [tick]);

  const logDone = status?.log === "done";
  const planDone = status?.plan === "approved";
  const stats = sum && sum.total_produced > 0 ? sum : null;
  const cur = sum?.currency || "Rp";
  const base = sum?.baseline_leftover_pct ?? null;
  const avoided = sum?.estimated_cost_avoided ?? 0;
  const points = ts.slice(-14).map((t) => ({ date: t.date, value: t.leftover_pct }));
  const hasData = loaded && !!stats;
  const hour = new Date().getHours();

  const cards = plan?.cards ?? [];
  const cookTotal = cards.reduce((s, c) => s + (c.final_qty ?? c.recommended), 0);
  const planApproved = plan?.approved ?? planDone;
  const wasteTop = [...dishes].filter((d) => d.total_leftover > 0).sort((a, b) => b.waste_cost - a.waste_cost).slice(0, 5);
  const maxWaste = Math.max(1, ...wasteTop.map((d) => d.waste_cost));

  const attention: Attention[] = [];
  if (loaded && dishCount === 0) attention.push({ id: "dishes", text: "You have no dishes yet.", action: "Add dishes", to: "menu" });
  if (loaded && dishCount !== 0 && noRecipe > 0) {
    attention.push({
      id: "recipes",
      text: `${plural(noRecipe, "dish", "dishes")} ${noRecipe === 1 ? "has" : "have"} no ingredients, so cost is incomplete.`,
      action: "Add ingredients",
      to: "menu",
    });
  }
  if (loaded && !logDone && hour >= 14 && dishCount !== 0) attention.push({ id: "log", text: "Today's service is not logged yet.", action: "Log today", to: "log" });
  if (loaded && !planDone && hour >= 15 && dishCount !== 0) attention.push({ id: "plan", text: "Tomorrow's plan is not approved yet.", action: "Open plan", to: "plan" });
  if (stats && stats.stockouts > 0) {
    attention.push({
      id: "stockouts",
      text: `A dish sold out ${plural(stats.stockouts, "time")} this week. Consider a bigger buffer.`,
      action: "Settings",
      to: "settings",
    });
  }
  if (wasteTop[0] && wasteTop[0].leftover_pct >= 0.15) {
    attention.push({
      id: "waste",
      text: `${wasteTop[0].menu_item_name} had ${pct(wasteTop[0].leftover_pct, 0)} left over this week.`,
      action: "Open plan",
      to: "plan",
    });
  }
  if (stats && stats.completeness_pct < 1) {
    attention.push({
      id: "gaps",
      text: `Only ${Math.round(stats.completeness_pct * 100)}% of cooking days are fully logged, so the numbers are less reliable.`,
      action: "Log a day",
      to: "log",
    });
  }

  const jobs = [
    { id: "plan", title: `Plan for ${fmtDate(tomorrowStr())}`, done: planDone, word: "Approved", pendingDetail: "Check the quantities, then approve.", doneDetail: "Approved. Cook from this plan.", todo: "Open plan", view: "View plan", to: "plan" },
    { id: "log", title: "Today's service log", done: logDone, word: "Logged", pendingDetail: "Enter what you cooked and sold.", doneDetail: "Everything is logged for today.", todo: "Log today", view: "Edit log", to: "log" },
  ];

  return (
    <div className="flex flex-col gap-10">
      <header>
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="mt-1 text-sm text-muted-foreground">{fmtDate(todayStr())}</p>
      </header>

      <section aria-label="Today" data-tour="today-status" className="grid gap-4 md:grid-cols-2">
        {jobs.map((j) => (
          <div key={j.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-lg bg-card p-5">
            <div className="min-w-0">
              <p className="font-semibold">{j.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{!loaded ? "Checking…" : j.done ? j.doneDetail : j.pendingDetail}</p>
              <p className="mt-2">
                <Status tone={j.done ? "good" : "pending"}>{!loaded ? "…" : j.done ? j.word : "To do"}</Status>
              </p>
            </div>
            <Button size="lg" variant={loaded && j.done ? "outline" : "default"} onClick={() => nav(j.to)}>
              {loaded && j.done ? j.view : j.todo}
            </Button>
          </div>
        ))}
      </section>

      <section aria-label="Last 7 days" className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-x-8 gap-y-6 rounded-lg bg-card p-5 lg:grid-cols-4" data-tour="kpis">
          <Kpi
            label="Leftover rate, 7 days"
            empty={!hasData}
            value={!loaded ? "Loading…" : stats ? pct(stats.leftover_pct) : "No data yet"}
            caption={stats ? deltaLine(stats, base) : "Appears after your first logged day."}
          />
          <Kpi
            label="Ingredients saved"
            empty={!hasData || avoided <= 0}
            value={!loaded ? "Loading…" : stats && avoided > 0 ? fmt(avoided, cur) : stats ? "Not yet" : "No data yet"}
            caption={stats && avoided > 0 ? "Compared with your baseline week." : "Counts once you beat your baseline."}
          />
          <Kpi
            label="Wasted, 7 days"
            empty={!hasData}
            value={!loaded ? "Loading…" : stats ? fmt(stats.waste_cost, cur) : "No data yet"}
            caption={stats ? `${plural(stats.total_leftover, "portion")} left over.` : "Ingredient cost of leftovers."}
          />
          <Kpi
            label="Sold out"
            empty={!hasData}
            value={!loaded ? "Loading…" : stats ? plural(stats.stockouts, "time") : "No data yet"}
            caption={stats ? `${Math.round(stats.completeness_pct * 100)}% of cooking days logged.` : "A dish ran out before closing."}
          />
        </div>
        <details className="text-sm text-muted-foreground">
          <summary className="cursor-pointer">How is this calculated?</summary>
          <p className="mt-2 max-w-prose">
            Leftover rate is portions left over divided by portions cooked. Your baseline is the leftover rate of your first 7 logged days. Ingredients
            saved is the drop in leftover rate since the baseline, times portions cooked, times average ingredient cost per portion. Wasted is the
            ingredient cost of the portions left over.
          </p>
        </details>
      </section>

      <section aria-label="Trend and attention" className="grid gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div data-tour="trend">
          <h2 className="text-lg font-semibold">Leftover trend</h2>
          <div className="mt-3">
            {points.length >= 2 ? (
              <TrendChart points={points} baseline={base} />
            ) : (
              <div className="grid h-48 place-items-center rounded-lg bg-muted/60 px-6 text-center text-sm text-muted-foreground">
                Log two days of service and the daily trend appears here, with your baseline as a dashed line.
              </div>
            )}
          </div>
        </div>

        <div>
          <h2 className="text-lg font-semibold">Needs attention</h2>
          {!loaded ? (
            <p className="mt-2 text-muted-foreground">Checking…</p>
          ) : attention.length === 0 ? (
            <p className="mt-2 text-muted-foreground">Nothing needs attention right now.</p>
          ) : (
            <ul className="mt-3 divide-y divide-border border-y border-border">
              {attention.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-3">
                  <p className="text-sm">{a.text}</p>
                  <Button variant="outline" size="sm" className="shrink-0" onClick={() => nav(a.to)}>{a.action}</Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section aria-label="Cooking list and waste" className="grid gap-10 lg:grid-cols-2">
        <div>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-semibold">Cooking list for {fmtDate(tomorrowStr())}</h2>
            {cookTotal > 0 && <Status tone={planApproved ? "good" : "pending"}>{planApproved ? "Approved" : "Draft"}</Status>}
          </div>
          {cards.length === 0 ? (
            <p className="mt-2 text-muted-foreground">{loaded ? "No dishes yet. Add them in Menu." : "Loading…"}</p>
          ) : cookTotal === 0 ? (
            <p className="mt-2 text-muted-foreground">
              No quantities set yet.{" "}
              <button type="button" className="underline underline-offset-4" onClick={() => nav("plan")}>Open the plan</button> and enter how many to cook.
            </p>
          ) : (
            <>
              <table className="mt-3 w-full text-sm">
                <tbody className="divide-y divide-border border-y border-border">
                  {cards.map((c) => {
                    const q = c.final_qty ?? c.recommended;
                    return (
                      <tr key={c.menu_item_id}>
                        <td className="py-3 pr-4 font-medium">{c.menu_item_name}</td>
                        <td className="py-3 text-right tabular-nums">
                          {q}
                          {c.final_qty != null && c.final_qty !== c.recommended && (
                            <span className="ml-2 text-muted-foreground">edited from {c.recommended}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="mt-3 flex items-center justify-between gap-3 text-sm">
                <span className="tabular-nums text-muted-foreground">Total {plural(cookTotal, "portion")}</span>
                <button type="button" className="underline underline-offset-4" onClick={() => nav("plan")}>
                  {planApproved ? "View plan" : "Review and approve"}
                </button>
              </div>
            </>
          )}
        </div>

        <div>
          <h2 className="text-lg font-semibold">Where food is wasted</h2>
          {wasteTop.length === 0 ? (
            <p className="mt-2 text-muted-foreground">{stats ? "No leftovers logged this week." : "Appears after your first logged day."}</p>
          ) : (
            <ul className="mt-3 flex flex-col gap-4">
              {wasteTop.map((d) => (
                <li key={d.menu_item_id}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-medium">{d.menu_item_name}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {pct(d.leftover_pct, 0)} left over · {fmt(d.waste_cost, cur)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 rounded-full bg-muted">
                    <div className="h-full rounded-full bg-foreground/70" style={{ width: `${(d.waste_cost / maxWaste) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {status?.demo && (
        <p className="text-sm text-muted-foreground">
          You are looking at sample data.{" "}
          <button
            type="button"
            className="underline underline-offset-4"
            onClick={() => {
              clearDemoData();
              setTick((t) => t + 1);
            }}
          >
            Clear it
          </button>{" "}
          to start fresh.
        </p>
      )}
    </div>
  );
}