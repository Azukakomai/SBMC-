import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowLeft, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, fmt } from "@/lib/api";
import {
  UNITS, UNIT_LABEL, blankIngredient, computeLine, defaultBuyUnit, formatBase, getDish, getOverview,
  isBlank, sameDim, saveDish, serialize, toDraft,
  type CostingOverview, type DishSummary, type DraftIngredient, type KnownIngredient, type Unit,
} from "@/lib/ingredients";

const selectCls =
  "h-9 w-full rounded-lg border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50";
const smallSelectCls =
  "h-8 rounded-lg border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

export function Menu() {
  const [overview, setOverview] = useState<CostingOverview | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setOverview(await getOverview());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the menu.");
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const live = Array.isArray(overview?.dishes);
  const dishes: DishSummary[] = live ? (overview?.dishes as DishSummary[]) : [];
  const known: KnownIngredient[] = Array.isArray(overview?.known_ingredients)
    ? (overview?.known_ingredients as KnownIngredient[])
    : [];
  const current = dishes.find((d) => d.menu_item_id === selected) ?? null;

  // On a wide screen, open the first dish right away so the recipe is never an empty pane.
  useEffect(() => {
    if (selected !== null) return;
    const list = overview && Array.isArray(overview.dishes) ? overview.dishes : [];
    if (list.length > 0 && window.matchMedia("(min-width: 1024px)").matches) setSelected(list[0].menu_item_id);
  }, [overview, selected]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Menu and recipes</h1>
        <p className="mt-1 max-w-prose text-sm text-muted-foreground">
          List what goes into one portion. Cost per portion, shopping quantities, and the biggest cost driver all come from these amounts.
        </p>
      </div>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {overview && !live && (
        <p className="rounded-lg border border-border p-3 text-sm text-muted-foreground">
          Recipes need the live backend. Set VITE_DEMO=false in demo/.env.local and restart the dev server.
        </p>
      )}

      <div className="grid gap-8 lg:grid-cols-[300px_minmax(0,1fr)]">
        <section aria-label="Dishes" className={selected !== null ? "hidden lg:block" : undefined}>
          <h2 className="sr-only">Dishes</h2>
          <NewDish
            defaultOpen={!!overview && live && dishes.length === 0}
            onCreated={async (id) => {
              await refresh();
              setSelected(id);
            }}
          />
          <ul className="mt-5 divide-y divide-border border-y border-border">
            {dishes.map((d) => (
              <li key={d.menu_item_id}>
                <button
                  type="button"
                  onClick={() => setSelected(d.menu_item_id)}
                  aria-current={selected === d.menu_item_id}
                  className={
                    "flex w-full items-baseline justify-between gap-3 px-2 py-3 text-left transition-colors hover:bg-muted/60 " +
                    (selected === d.menu_item_id ? "bg-muted" : "")
                  }
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{d.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {d.ingredient_count === 0
                        ? "No ingredients yet"
                        : `${d.ingredient_count} ingredient${d.ingredient_count > 1 ? "s" : ""}${d.top_driver ? ` · biggest cost: ${d.top_driver}` : ""}`}
                    </span>
                  </span>
                  <span className={"shrink-0 tabular-nums " + (d.cost_per_portion > 0 ? "text-sm" : "text-xs text-muted-foreground")}>
                    {d.cost_per_portion > 0 ? fmt(d.cost_per_portion) : "No cost yet"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {overview && dishes.length === 0 && live && (
            <p className="mt-3 text-sm text-muted-foreground">No dishes yet. Add the first one above.</p>
          )}
        </section>

        <section aria-label="Recipe" className={selected === null ? "hidden lg:block" : undefined}>
          {current ? (
            <RecipeSheet
              key={current.menu_item_id}
              dish={current}
              known={known}
              onChanged={refresh}
              onBack={() => setSelected(null)}
              onRemoved={() => {
                setSelected(null);
                void refresh();
              }}
            />
          ) : (
            <p className="max-w-prose py-10 text-sm text-muted-foreground">
              {dishes.length === 0
                ? "Add your first dish, then list what goes into one portion."
                : "Pick a dish to see and edit its recipe."}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

function NewDish({ onCreated, defaultOpen }: { onCreated: (id: number) => void | Promise<void>; defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const [name, setName] = useState("");
  const [batch, setBatch] = useState<number | "">(1);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (defaultOpen) setOpen(true);
  }, [defaultOpen]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setErr(null);
    try {
      const created = await api<{ id: number }>("/menu", {
        method: "POST",
        body: {
          name: name.trim(),
          recipe: "",
          cost_per_portion: 0,
          min_batch: Math.max(1, Math.floor(Number(batch) || 1)),
          track_trends: false,
          trend_keyword: null,
        },
      });
      setName("");
      setBatch(1);
      setOpen(false);
      await onCreated(created.id);
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Could not add the dish.");
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        <Plus className="size-4" aria-hidden="true" /> Add dish
      </Button>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-lg bg-card p-4">
      <label htmlFor="new-dish" className="text-sm font-medium">Dish name</label>
      <Input id="new-dish" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Soto ayam" />
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <label htmlFor="new-batch">Cooked in batches of</label>
        <Input
          id="new-batch" type="number" min={1} step={1} inputMode="numeric" value={batch}
          onChange={(e) => setBatch(e.target.value === "" ? "" : Number(e.target.value))}
          className="w-20 tabular-nums"
        />
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={busy || !name.trim()}>Add dish</Button>
        <Button type="button" variant="ghost" onClick={() => { setOpen(false); setErr(null); }}>Cancel</Button>
      </div>
      {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
    </form>
  );
}

function RecipeSheet({
  dish, known, onChanged, onRemoved, onBack,
}: {
  dish: DishSummary;
  known: KnownIngredient[];
  onChanged: () => Promise<void>;
  onRemoved: () => void;
  onBack: () => void;
}) {
  const [rows, setRows] = useState<DraftIngredient[]>([]);
  const [baseline, setBaseline] = useState("[]");
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [portions, setPortions] = useState<number | "">(50);
  const [name, setName] = useState(dish.name);
  const [batch, setBatch] = useState<number | "">(dish.min_batch);

  useEffect(() => {
    let alive = true;
    getDish(dish.menu_item_id)
      .then((d) => {
        if (!alive) return;
        const drafts = (Array.isArray(d.ingredients) ? d.ingredients : []).map(toDraft);
        setRows(drafts);
        setBaseline(serialize(drafts));
        setLoaded(true);
      })
      .catch((e: Error) => {
        if (!alive) return;
        setError(e.message);
        setLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, [dish.menu_item_id]);

  const lines = useMemo(() => rows.map(computeLine), [rows]);
  const active = rows.map((r, i) => ({ r, l: lines[i] })).filter((x) => !isBlank(x.r));
  const invalid = active.filter((x) => !x.l.ok);
  const total = active.reduce((s, x) => s + (x.l.ok ? x.l.cost : 0), 0);
  const unpriced = active.filter((x) => x.l.ok && x.l.warn).length;
  const dirty = serialize(rows) !== baseline;
  const canSave = loaded && !saving && dirty;

  const shares = active
    .filter((x) => x.l.ok && x.l.cost > 0)
    .map((x) => ({ key: x.r.key, name: x.r.name.trim(), cost: x.l.cost, share: total > 0 ? x.l.cost / total : 0 }))
    .sort((a, b) => b.cost - a.cost);

  const n = Math.max(0, Math.floor(Number(portions) || 0));

  const update = (key: string, patch: Partial<DraftIngredient>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  function addRow() {
    const r = blankIngredient();
    setRows((rs) => [...rs, r]);
    setFocusKey(r.key);
  }
  const dropRow = (key: string) => setRows((rs) => rs.filter((r) => r.key !== key));

  function changeUnit(r: DraftIngredient, unit: Unit) {
    update(r.key, { unit, buy_unit: sameDim(unit, r.buy_unit) ? r.buy_unit : defaultBuyUnit(unit) });
  }

  function prefill(r: DraftIngredient) {
    if (r.buy_price !== "") return;
    const k = known.find((x) => x.name.toLowerCase() === r.name.trim().toLowerCase());
    if (!k) return;
    update(r.key, {
      ...(r.qty === "" ? { unit: k.unit } : {}),
      buy_price: k.buy_price > 0 ? k.buy_price : "",
      buy_qty: k.buy_qty,
      buy_unit: k.buy_unit,
    });
  }

  async function save() {
    if (invalid.length > 0) {
      setShowErrors(true);
      setError(`${invalid.length} ingredient${invalid.length > 1 ? "s need" : " needs"} attention before saving.`);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await saveDish(dish.menu_item_id, rows);
      const drafts = (Array.isArray(res.ingredients) ? res.ingredients : []).map(toDraft);
      setRows(drafts);
      setBaseline(serialize(drafts));
      setShowErrors(false);
      setNote(`Saved. Cost per portion is now ${fmt(res.cost_per_portion)}.`);
      await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the recipe.");
    } finally {
      setSaving(false);
    }
  }

  async function saveDetails() {
    const patch: Record<string, unknown> = {};
    if (name.trim() && name.trim() !== dish.name) patch.name = name.trim();
    if (!name.trim()) setName(dish.name);
    const b = Math.floor(Number(batch) || 0);
    if (b >= 1 && b !== dish.min_batch) patch.min_batch = b;
    if (batch === "" || b < 1) setBatch(dish.min_batch);
    if (Object.keys(patch).length === 0) return;
    try {
      await api(`/menu/${dish.menu_item_id}`, { method: "PATCH", body: patch });
      await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update the dish.");
    }
  }

  async function removeDish() {
    if (!window.confirm(`Remove ${dish.name} from the menu? Past logs are kept.`)) return;
    try {
      await api(`/menu/${dish.menu_item_id}`, { method: "DELETE" });
      onRemoved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not remove the dish.");
    }
  }

  return (
    <div
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
          e.preventDefault();
          if (canSave) void save();
        }
      }}
    >
      <Button type="button" variant="ghost" size="sm" onClick={onBack} className="mb-3 -ml-2 lg:hidden">
        <ArrowLeft className="size-4" aria-hidden="true" /> All dishes
      </Button>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 flex-1 flex-wrap items-end gap-4">
          <div className="min-w-0 flex-1">
            <label htmlFor="dish-name" className="text-sm text-muted-foreground">Dish name</label>
            <Input
              id="dish-name" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => void saveDetails()}
              className="mt-1 h-10 text-lg font-bold"
            />
          </div>
          <div>
            <label htmlFor="dish-batch" className="text-sm text-muted-foreground">Batch of</label>
            <Input
              id="dish-batch" type="number" min={1} step={1} inputMode="numeric" value={batch}
              onChange={(e) => setBatch(e.target.value === "" ? "" : Number(e.target.value))}
              onBlur={() => void saveDetails()} className="mt-1 h-10 w-20 tabular-nums"
            />
          </div>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={() => void removeDish()}>Remove dish</Button>
      </div>

      <div className="mt-6 grid gap-8 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div>
          <h2 className="text-base font-semibold">Ingredients for one portion</h2>

          {!loaded && <p className="mt-3 text-sm text-muted-foreground">Loading recipe…</p>}

          {loaded && rows.length === 0 && (
            <div className="mt-3 max-w-prose text-sm text-muted-foreground">
              <p>No ingredients yet. Add what goes into a single portion, with the amount and how you buy it.</p>
              <Button type="button" className="mt-3" onClick={addRow}>
                <Plus className="size-4" aria-hidden="true" /> Add the first ingredient
              </Button>
            </div>
          )}

          {rows.length > 0 && (
            <>
              <ul className="mt-2 divide-y divide-border border-y border-border">
                {rows.map((r, i) => {
                  const l = lines[i];
                  const showError = !l.ok && !isBlank(r) && (showErrors || (l.error ?? "").startsWith("Used in"));
                  return (
                    <li key={r.key} className="py-4">
                      <div className="grid grid-cols-[minmax(0,1fr)_5.5rem_7rem_2.25rem] items-center gap-2">
                        <Input
                          aria-label="Ingredient name" list="known-ingredients" placeholder="Ingredient, e.g. chicken thigh"
                          value={r.name} autoFocus={focusKey === r.key}
                          onChange={(e) => update(r.key, { name: e.target.value })}
                          onBlur={() => prefill(r)} className="h-9"
                        />
                        <Input
                          aria-label="Amount per portion" type="number" min={0} step="any" inputMode="decimal"
                          placeholder="Amount" value={r.qty}
                          onChange={(e) => update(r.key, { qty: e.target.value === "" ? "" : Number(e.target.value) })}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && i === rows.length - 1 && r.qty !== "") {
                              e.preventDefault();
                              addRow();
                            }
                          }}
                          className="h-9 tabular-nums"
                        />
                        <select
                          aria-label="Unit per portion" value={r.unit}
                          onChange={(e) => changeUnit(r, e.target.value as Unit)} className={selectCls}
                        >
                          {UNITS.map((u) => (
                            <option key={u} value={u}>{UNIT_LABEL[u]}</option>
                          ))}
                        </select>
                        <Button
                          type="button" variant="ghost" size="icon"
                          aria-label={`Remove ${r.name.trim() || "ingredient"}`} onClick={() => dropRow(r.key)}
                        >
                          <X className="size-4" aria-hidden="true" />
                        </Button>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
                        <span>Bought at</span>
                        <Input
                          aria-label="Purchase price" type="number" min={0} step="any" inputMode="decimal" placeholder="Rp"
                          value={r.buy_price}
                          onChange={(e) => update(r.key, { buy_price: e.target.value === "" ? "" : Number(e.target.value) })}
                          className="h-8 w-28 tabular-nums"
                        />
                        <span>per</span>
                        <Input
                          aria-label="Purchase size" type="number" min={0} step="any" inputMode="decimal"
                          value={r.buy_qty}
                          onChange={(e) => update(r.key, { buy_qty: e.target.value === "" ? "" : Number(e.target.value) })}
                          className="h-8 w-16 tabular-nums"
                        />
                        <select
                          aria-label="Purchase unit" value={r.buy_unit}
                          onChange={(e) => update(r.key, { buy_unit: e.target.value as Unit })} className={smallSelectCls}
                        >
                          {UNITS.map((u) => (
                            <option key={u} value={u}>{UNIT_LABEL[u]}</option>
                          ))}
                        </select>
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-3 text-sm text-muted-foreground">
                        <div className="flex items-center gap-2">
                          <span>Trim loss</span>
                          <Input
                            aria-label="Trim loss percent" type="number" min={0} max={90} step="any" inputMode="decimal"
                            placeholder="0" value={r.loss_pct}
                            onChange={(e) => update(r.key, { loss_pct: e.target.value === "" ? "" : Number(e.target.value) })}
                            className="h-8 w-16 tabular-nums"
                          />
                          <span>%</span>
                        </div>
                        <span className="tabular-nums text-foreground">{l.ok ? fmt(l.cost) : "—"}</span>
                      </div>

                      {showError && <p role="alert" className="mt-1 text-xs text-destructive">{l.error}</p>}
                      {l.ok && l.warn && <p className="mt-1 text-xs text-muted-foreground">{l.warn}</p>}
                    </li>
                  );
                })}
              </ul>
              <datalist id="known-ingredients">
                {known.map((k) => (
                  <option key={k.name} value={k.name} />
                ))}
              </datalist>
              <Button type="button" variant="secondary" size="sm" className="mt-3" onClick={addRow}>
                <Plus className="size-4" aria-hidden="true" /> Add ingredient
              </Button>
            </>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button type="button" onClick={() => void save()} disabled={!canSave}>
              {saving ? "Saving…" : "Save recipe"}
            </Button>
            <span className="text-xs text-muted-foreground">Ctrl+S</span>
            <span aria-live="polite" className="text-sm text-muted-foreground">
              {dirty ? "Unsaved changes" : note}
            </span>
          </div>
          {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
        </div>

        <aside aria-label="Cost insights" className="flex flex-col gap-6 xl:sticky xl:top-24 xl:self-start">
          <div>
            <p className="text-sm text-muted-foreground">Cost per portion</p>
            {total > 0 ? (
              <p className="mt-1 text-3xl font-bold tabular-nums">{fmt(total)}</p>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">Fill in amounts and prices to see this.</p>
            )}
            {unpriced > 0 && (
              <p className="mt-1 text-xs text-muted-foreground">
                {unpriced} ingredient{unpriced > 1 ? "s have" : " has"} no price, so this is understated.
              </p>
            )}
          </div>

          {shares.length > 0 && (
            <div>
              <p className="text-sm font-medium">Where the cost goes</p>
              <div
                className="mt-2 flex h-2 gap-px overflow-hidden rounded-full bg-muted"
                role="img"
                aria-label={`Biggest cost: ${shares[0].name}, ${Math.round(shares[0].share * 100)} percent`}
              >
                {shares.map((s, i) => (
                  <span
                    key={s.key} className="h-full bg-foreground"
                    style={{ width: `${s.share * 100}%`, opacity: Math.max(0.2, 1 - i * 0.16) }}
                  />
                ))}
              </div>
              <ul className="mt-3 divide-y divide-border text-sm">
                {shares.map((s) => (
                  <li key={s.key} className="flex items-baseline justify-between gap-3 py-1.5">
                    <span className="truncate">{s.name}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">{Math.round(s.share * 100)}%</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {active.some((x) => x.l.ok) && (
            <div>
              <label htmlFor="portions" className="text-sm font-medium">Shopping for</label>
              <div className="mt-2 flex items-center gap-2">
                <Input
                  id="portions" type="number" min={1} step={1} inputMode="numeric" value={portions}
                  onChange={(e) => setPortions(e.target.value === "" ? "" : Number(e.target.value))}
                  className="h-9 w-24 tabular-nums"
                />
                <span className="text-sm text-muted-foreground">portions</span>
              </div>
              <ul className="mt-3 divide-y divide-border text-sm">
                {active
                  .filter((x) => x.l.ok)
                  .map((x) => (
                    <li key={x.r.key} className="flex items-baseline justify-between gap-3 py-1.5">
                      <span className="truncate">{x.r.name.trim()}</span>
                      <span className="shrink-0 tabular-nums">{formatBase(x.l.rawBase * n, x.l.dim)}</span>
                    </li>
                  ))}
              </ul>
              <p className="mt-2 text-xs text-muted-foreground">
                Includes trim loss. Estimated cost {fmt(total * n)}.
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}