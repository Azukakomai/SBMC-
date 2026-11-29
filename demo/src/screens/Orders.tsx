import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { DayPicker } from "@/components/day-picker";
import { api, todayStr, tomorrowStr, type MenuItem } from "@/lib/api";
import { fmtDate, plural, relativeDay } from "@/lib/format";
import { fieldClass, stepperClass } from "@/lib/ui";

interface OrderRow {
  id: number;
  menu_item_id: number;
  date: string;
  qty: number;
  customer: string | null;
  note: string | null;
}

export function Orders({ nav }: { nav?: (s: string) => void }) {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [date, setDate] = useState(tomorrowStr());
  const [dishId, setDishId] = useState("");
  const [qty, setQty] = useState<number | "">("");
  const [customer, setCustomer] = useState("");
  const [note, setNote] = useState("");
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api<MenuItem[]>("/menu")
      .then((m) => {
        if (!alive) return;
        const list = Array.isArray(m) ? m : [];
        setItems(list);
        setDishId((prev) => prev || (list[0] ? String(list[0].id) : ""));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    try {
      const list = await api<OrderRow[]>("/orders?date=" + date);
      setOrders(Array.isArray(list) ? list.filter((o) => o.date === date) : []);
    } catch {
      setOrders([]);
    }
  }, [date]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const groups = useMemo(() => {
    const g = new Map<number, OrderRow[]>();
    orders.forEach((o) => g.set(o.menu_item_id, [...(g.get(o.menu_item_id) ?? []), o]));
    return [...g.entries()].map(([id, list]) => ({
      id,
      name: items.find((d) => d.id === id)?.name ?? `Dish ${id}`,
      total: list.reduce((s, o) => s + o.qty, 0),
      list,
    }));
  }, [orders, items]);

  const grand = groups.reduce((s, g) => s + g.total, 0);
  const maxTotal = Math.max(1, ...groups.map((g) => g.total));
  const rel = relativeDay(date, todayStr());
  const bump = (n: number) => {
    setQty((q) => Math.max(0, (Number(q) || 0) + n));
    setMessage(null);
  };

  async function add(e: FormEvent) {
    e.preventDefault();
    const q = Number(qty);
    if (!dishId || !(q > 0)) {
      setError("Pick a dish and enter how many.");
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await api("/orders", {
        method: "POST",
        body: { menu_item_id: Number(dishId), date, qty: q, customer: customer.trim() || null, note: note.trim() || null },
      });
      const name = items.find((d) => d.id === Number(dishId))?.name ?? "dish";
      setQty("");
      setCustomer("");
      setNote("");
      setMessage(`Added ${q} ${name}.`);
      await refresh();
    } catch (ex) {
      setError(ex instanceof Error ? ex.message : "Could not add the order.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: number) {
    setError(null);
    setMessage(null);
    try {
      await api("/orders/" + id, { method: "DELETE" });
      await refresh();
    } catch (ex) {
      setError(ex instanceof Error ? ex.message : "Could not remove the order.");
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-wrap items-start justify-between gap-6">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">Confirmed orders</h1>
          <p className="mt-1 max-w-prose text-sm text-muted-foreground">
            Orders you already know about for a day. They count toward that day's plan.
          </p>
        </div>
        <DayPicker
          label="Order date"
          value={date}
          onChange={(v) => {
            setMessage(null);
            setDate(v);
          }}
        />
      </header>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <form onSubmit={add} className="flex flex-col gap-6 self-start rounded-lg bg-card p-5">
          <h2 className="text-lg font-semibold">New order for {rel ? rel.toLowerCase() : fmtDate(date)}</h2>

          <fieldset>
            <legend className="text-sm font-medium">Dish</legend>
            {items.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">No dishes yet. Add them in Menu first.</p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                {items.map((d) => (
                  <label key={d.id} className="cursor-pointer">
                    <input
                      type="radio"
                      name="order-dish"
                      value={String(d.id)}
                      checked={dishId === String(d.id)}
                      onChange={() => setDishId(String(d.id))}
                      className="peer sr-only"
                    />
                    <span className="flex h-11 items-center rounded-lg bg-muted px-4 text-sm transition-colors peer-checked:bg-foreground peer-checked:font-semibold peer-checked:text-background peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
                      {d.name}
                    </span>
                  </label>
                ))}
              </div>
            )}
          </fieldset>

          <div>
            <label htmlFor="order-qty" className="text-sm font-medium">Portions</label>
            <div className="mt-2 flex items-center gap-2">
              <Button type="button" variant="outline" size="icon-lg" aria-label="Fewer portions" onClick={() => bump(-1)}>&minus;</Button>
              <input
                id="order-qty"
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                placeholder="0"
                className={stepperClass}
                value={qty}
                onChange={(e) => {
                  setQty(e.target.value === "" ? "" : Math.max(0, Math.floor(Number(e.target.value)) || 0));
                  setMessage(null);
                }}
              />
              <Button type="button" variant="outline" size="icon-lg" aria-label="More portions" onClick={() => bump(1)}>+</Button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {[5, 10, 20].map((n) => (
                <Button key={n} type="button" variant="ghost" size="sm" onClick={() => bump(n)}>+{n}</Button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="order-customer" className="text-sm font-medium">For (optional)</label>
            <input
              id="order-customer"
              className={`${fieldClass} mt-2`}
              placeholder="Customer or event"
              value={customer}
              onChange={(e) => setCustomer(e.target.value)}
            />
            <details className="mt-2 text-sm">
              <summary className="cursor-pointer text-muted-foreground">Add a note</summary>
              <input aria-label="Note" className={`${fieldClass} mt-2`} value={note} onChange={(e) => setNote(e.target.value)} />
            </details>
          </div>

          <div>
            <Button type="submit" size="lg" className="w-full" disabled={busy || items.length === 0}>Add order</Button>
            <p aria-live="polite" className="mt-3 text-sm text-muted-foreground">{message}</p>
            {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
          </div>
        </form>

        <section aria-label="Orders for this date" className="min-w-0">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold">Confirmed for {fmtDate(date)}</h2>
              <p className="mt-1 text-sm tabular-nums text-muted-foreground">
                {plural(grand, "portion")} across {plural(groups.length, "dish", "dishes")}
              </p>
            </div>
            {nav && <Button variant="outline" size="sm" onClick={() => nav("plan")}>Open plan</Button>}
          </div>

          {groups.length === 0 ? (
            <div className="mt-4 grid h-44 place-items-center rounded-lg bg-muted/60 px-6 text-center text-sm text-muted-foreground">
              No orders for this day yet. Orders you add appear here and count toward the plan.
            </div>
          ) : (
            <ul className="mt-4 flex flex-col gap-3">
              {groups.map((g) => (
                <li key={g.id} className="rounded-lg bg-card p-4">
                  <div className="flex items-baseline justify-between gap-4">
                    <h3 className="font-semibold">{g.name}</h3>
                    <p className="text-2xl font-bold tabular-nums">{g.total}</p>
                  </div>
                  <div className="mt-2 h-2 rounded-full bg-muted">
                    <div className="h-full rounded-full bg-foreground/70" style={{ width: `${(g.total / maxTotal) * 100}%` }} />
                  </div>
                  <details className="mt-3 text-sm">
                    <summary className="cursor-pointer text-muted-foreground">{plural(g.list.length, "order")}</summary>
                    <ul className="mt-2 divide-y divide-border">
                      {g.list.map((o) => (
                        <li key={o.id} className="flex items-center justify-between gap-3 py-2">
                          <span className="min-w-0 truncate tabular-nums">
                            {o.qty}
                            {o.customer ? ` · ${o.customer}` : ""}
                            {o.note ? ` · ${o.note}` : ""}
                          </span>
                          <Button type="button" variant="ghost" size="sm" onClick={() => void remove(o.id)} aria-label={`Remove order of ${o.qty} ${g.name}`}>
                            Remove
                          </Button>
                        </li>
                      ))}
                    </ul>
                  </details>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}