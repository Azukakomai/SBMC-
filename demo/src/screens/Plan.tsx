import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { DayPicker } from "@/components/day-picker";
import { Status } from "@/components/status";
import { api, fmt, todayStr, tomorrowStr, type PlanCard, type PlanResponse } from "@/lib/api";
import { fmtDate, plural, relativeDay } from "@/lib/format";
import { computeLine, formatBase, getDish, toDraft, type Dim, type DraftIngredient } from "@/lib/ingredients";
import { selectClass, stepperClass } from "@/lib/ui";

type PlanData = PlanResponse & { approved?: boolean };

const REASONS = [
  { value: "event", label: "Event nearby" },
  { value: "rain", label: "Rain" },
  { value: "promo", label: "Promotion" },
  { value: "other", label: "Other" },
];

/** A brand-new dish has no history, so the app has nothing sensible to suggest. */
const noSuggestion = (c: PlanCard) => c.final_qty == null && c.recommended === 0 && c.confirmed_orders === 0;

interface ShopLine {
  name: string;
  dim: Dim;
  base: number;
  cost: number;
}

export function Plan() {
  const [date, setDate] = useState(tomorrowStr());
  const [plan, setPlan] = useState<PlanData | null>(null);
  const [qty, setQty] = useState<Record<number, number | "">>({});
  const [reasons, setReasons] = useState<Record<number, string>>({});
  const [recipes, setRecipes] = useState<Record<number, DraftIngredient[]>>({});
  const [approved, setApproved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const p = await api<PlanData>("/plan/" + date);
      const cards = Array.isArray(p?.cards) ? p.cards : [];
      const q: Record<number, number | ""> = {};
      cards.forEach((c) => {
        q[c.menu_item_id] = noSuggestion(c) ? "" : (c.final_qty ?? c.recommended);
      });
      setPlan({ ...p, cards });
      setQty(q);
      setReasons({});
      setApproved(!!p.approved);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the plan.");
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    (plan?.cards ?? [])
      .filter((c) => recipes[c.menu_item_id] === undefined)
      .forEach((c) => {
        getDish(c.menu_item_id)
          .then((d) => setRecipes((r) => ({ ...r, [c.menu_item_id]: (Array.isArray(d.ingredients) ? d.ingredients : []).map(toDraft) })))
          .catch(() => setRecipes((r) => ({ ...r, [c.menu_item_id]: [] })));
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan]);

  const cards = plan?.cards ?? [];
  const savedQty = (c: PlanCard) => c.final_qty ?? c.recommended;
  const changed = cards.filter((c) => qty[c.menu_item_id] !== "" && Number(qty[c.menu_item_id]) !== savedQty(c));
  const edits = changed.filter((c) => !noSuggestion(c));
  const incomplete = cards.some((c) => qty[c.menu_item_id] === "");
  const approvedView = approved && changed.length === 0;
  const total = cards.reduce((s, c) => s + (Number(qty[c.menu_item_id]) || 0), 0);
  const rel = relativeDay(date, todayStr());

  const { shopping, missing } = useMemo(() => {
    const acc = new Map<string, ShopLine>();
    let miss = 0;
    cards.forEach((c) => {
      const q = Number(qty[c.menu_item_id]) || 0;
      if (q <= 0) return;
      const rows = recipes[c.menu_item_id];
      if (rows !== undefined && rows.filter((r) => computeLine(r).ok).length === 0) miss += 1;
      (rows ?? []).forEach((r) => {
        const l = computeLine(r);
        if (!l.ok) return;
        const key = `${r.name.trim().toLowerCase()}|${l.dim}`;
        const cur = acc.get(key) ?? { name: r.name.trim(), dim: l.dim, base: 0, cost: 0 };
        cur.base += l.rawBase * q;
        cur.cost += l.cost * q;
        acc.set(key, cur);
      });
    });
    return { shopping: [...acc.values()].sort((a, b) => b.cost - a.cost), missing: miss };
  }, [cards, qty, recipes]);
  const shopCost = shopping.reduce((s, x) => s + x.cost, 0);

  const setValue = (id: number, v: number | "") => {
    setQty((q) => ({ ...q, [id]: v }));
    setNote(null);
  };
  const step = (c: PlanCard, dir: 1 | -1) => {
    const cur = Number(qty[c.menu_item_id]) || 0;
    setValue(c.menu_item_id, Math.max(0, cur + dir * Math.max(1, c.min_batch)));
  };

  async function approve() {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      for (const c of changed) {
        await api("/plan/override", {
          method: "POST",
          body: { menu_item_id: c.menu_item_id, final_qty: Number(qty[c.menu_item_id]), reason: reasons[c.menu_item_id] ?? "other", date },
        });
      }
      await api("/plan/" + date + "/approve", { method: "POST" });
      await load();
      setApproved(true);
      setNote("Approved. This is the cooking list.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not approve the plan.");
    } finally {
      setBusy(false);
    }
  }

  async function copyList() {
    const lines = shopping.map((s) => `- ${s.name}: ${formatBase(s.base, s.dim)}`);
    try {
      await navigator.clipboard.writeText(`Shopping list for ${fmtDate(date)}\n${lines.join("\n")}`);
      setNote("Shopping list copied. Paste it into WhatsApp.");
    } catch {
      setNote("Could not copy. Select the list and copy it by hand.");
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-wrap items-start justify-between gap-6">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">{rel ? `${rel}'s plan` : `Plan for ${fmtDate(date)}`}</h1>
          <p className="mt-1 max-w-prose text-sm text-muted-foreground">
            Check each number and change what you need. Once you approve, it becomes your cooking list.
          </p>
          <p className="mt-3">
            <Status tone={approvedView ? "good" : "pending"}>{approvedView ? "Approved" : "Not approved yet"}</Status>
          </p>
        </div>
        <DayPicker
          label="Plan date"
          value={date}
          onChange={(v) => {
            setLoading(true);
            setNote(null);
            setDate(v);
          }}
        />
      </header>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {loading && <p className="text-muted-foreground">Loading…</p>}
      {!loading && cards.length === 0 && !error && (
        <p className="max-w-prose text-muted-foreground">No active dishes yet. Add them in Menu, then come back.</p>
      )}

      {cards.length > 0 && (
        <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_320px]">
          <ul className="divide-y divide-border border-y border-border self-start">
            {cards.map((c) => {
              const id = c.menu_item_id;
              const v = qty[id] ?? "";
              const fresh = noSuggestion(c);
              const showReason = !fresh && changed.some((x) => x.menu_item_id === id);
              return (
                <li key={id} className="py-5">
                  <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
                    <div className="min-w-0 flex-1">
                      <h2 className="text-lg font-semibold">{c.menu_item_name}</h2>
                      {fresh ? (
                        <p className="mt-1 max-w-prose text-sm text-muted-foreground">
                          No history yet, so there is no suggestion. Enter how many you plan to cook.
                        </p>
                      ) : (
                        <>
                          <p className="mt-1 text-sm tabular-nums text-muted-foreground">
                            {c.confirmed_orders} ordered + {Math.round(c.estimated_extra)} expected + {c.buffer_qty} buffer
                            {c.min_batch > 1 ? `, rounded to batches of ${c.min_batch}` : ""}
                          </p>
                          {c.confidence === "Low" && (
                            <p className="mt-1 text-sm text-muted-foreground">Little history so far. Check this number yourself.</p>
                          )}
                        </>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Button type="button" variant="outline" size="icon-lg" aria-label={`Fewer ${c.menu_item_name}`} onClick={() => step(c, -1)}>
                        &minus;
                      </Button>
                      <input
                        aria-label={`Portions of ${c.menu_item_name}`}
                        type="number"
                        inputMode="numeric"
                        min={0}
                        step={1}
                        placeholder="0"
                        className={stepperClass}
                        value={v}
                        onChange={(e) => setValue(id, e.target.value === "" ? "" : Math.max(0, Math.floor(Number(e.target.value)) || 0))}
                      />
                      <Button type="button" variant="outline" size="icon-lg" aria-label={`More ${c.menu_item_name}`} onClick={() => step(c, 1)}>
                        +
                      </Button>
                    </div>
                  </div>

                  {showReason && (
                    <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                      <label htmlFor={`reason-${id}`} className="text-muted-foreground">Why change it?</label>
                      <select
                        id={`reason-${id}`}
                        className={`${selectClass} max-w-48`}
                        value={reasons[id] ?? "other"}
                        onChange={(e) => setReasons((r) => ({ ...r, [id]: e.target.value }))}
                      >
                        {REASONS.map((r) => (
                          <option key={r.value} value={r.value}>{r.label}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {!fresh && (
                    <details className="mt-3 text-sm text-muted-foreground">
                      <summary className="cursor-pointer">How this was worked out</summary>
                      <p className="mt-2 max-w-prose">
                        {c.reason} Method: {c.engine === "ml" ? "learned from your history" : "average of similar days"}.
                      </p>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>

          <aside aria-label="Summary" className="flex flex-col gap-8 xl:sticky xl:top-6 xl:self-start">
            <section aria-label="Approve" className="rounded-lg bg-card p-5">
              <p className="text-sm text-muted-foreground">Total to cook</p>
              <p className="mt-1 text-4xl font-bold tabular-nums">{total}</p>
              <p className="text-sm text-muted-foreground">portions across {plural(cards.length, "dish", "dishes")}</p>
              <Button size="lg" className="mt-4 w-full" onClick={() => void approve()} disabled={busy || incomplete || approvedView}>
                {approvedView ? "Approved" : edits.length > 0 ? `Approve with ${plural(edits.length, "change")}` : "Approve plan"}
              </Button>
              {incomplete && <p className="mt-3 text-sm text-muted-foreground">Enter a quantity for each dish to approve.</p>}
              <p aria-live="polite" className="mt-3 text-sm">{note}</p>
            </section>

            <section aria-label="Shopping list">
              <h2 className="text-lg font-semibold">Shopping list</h2>
              {shopping.length === 0 ? (
                <p className="mt-2 text-sm text-muted-foreground">
                  {total === 0 ? "Set quantities to see what to buy." : "Add ingredients to your dishes in Menu and the list appears here."}
                </p>
              ) : (
                <>
                  <ul className="mt-3 divide-y divide-border border-y border-border text-sm">
                    {shopping.map((s) => (
                      <li key={`${s.name}|${s.dim}`} className="flex items-baseline justify-between gap-3 py-2">
                        <span className="truncate">{s.name}</span>
                        <span className="shrink-0 tabular-nums">{formatBase(s.base, s.dim)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-xs text-muted-foreground">Includes trim loss. Estimated cost {fmt(shopCost)}.</p>
                  {missing > 0 && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {plural(missing, "dish", "dishes")} without ingredients {missing === 1 ? "is" : "are"} missing from this list.
                    </p>
                  )}
                  <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => void copyList()}>
                    Copy for WhatsApp
                  </Button>
                </>
              )}
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}