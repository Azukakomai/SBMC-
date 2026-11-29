// DapurPresisi demo API - local-first. No backend, no network.
// Same endpoints and shapes as the FastAPI backend. Data lives in
// localStorage, and every number on screen is computed from it.
export const API_BASE = "";

export const session = {
  get token() { return "demo"; },
  set token(_v: string) {},
  clear() {},
};

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 0) { super(message); this.status = status; }
}

// ---- types ----
export interface Kitchen { id: number; name: string; buffer_pct: number; operating_days: string; currency: string; app_start_date: string | null }
export interface MenuItem { id: number; kitchen_id: number; name: string; recipe: string; cost_per_portion: number; min_batch: number; active: boolean; track_trends: boolean; trend_keyword: string | null }
export interface PlanCard { menu_item_id: number; menu_item_name: string; date: string; confirmed_orders: number; estimated_extra: number; buffer_qty: number; recommended: number; min_batch: number; confidence: string; reason: string; engine: string; trend_velocity: number | null; recommendation_id: number | null; final_qty?: number | null }
export interface PlanResponse { kitchen_id: number; date: string; buffer_pct: number; cards: PlanCard[] }
export interface OrderTotal { menu_item_id: number; menu_item_name: string; total_qty: number }
export interface ResultsSummary { leftover_pct: number; total_produced: number; total_sold: number; total_leftover: number; waste_cost: number; estimated_cost_avoided: number; baseline_leftover_pct: number | null; stockouts: number; completeness_pct: number; currency: string }
export interface DishStat { menu_item_id: number; menu_item_name: string; total_leftover: number; total_produced: number; leftover_pct: number; waste_cost: number }
export interface TimePoint { date: string; leftover_pct: number }
export interface MLStatus { active: boolean; engine_in_use: string; version: number | null; n_samples: number; metrics: Record<string, unknown> | null }
export interface DayStatus { plan: "pending" | "approved"; log: "pending" | "done"; demo: boolean }

// ---- dates (local time, not UTC) ----
const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const shift = (s: string, days: number) => { const d = parse(s); d.setDate(d.getDate() + days); return ymd(d); };
export const todayStr = () => ymd(new Date());
export const tomorrowStr = () => shift(todayStr(), 1);
export const daysAgo = (n: number) => shift(todayStr(), -n);
export const fmt = (n: number, cur = "Rp") => cur + " " + Math.round(n || 0).toLocaleString("id-ID");

const DAY_NAMES = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const inRange = (d: string, from: string, to: string) => d >= from && d <= to;

// ---- local store ----
interface Order { id: number; menu_item_id: number; date: string; qty: number; customer: string | null; note: string | null }
interface LogRow { menu_item_id: number; date: string; produced: number; sold: number; leftover: number; sold_out: boolean; sold_out_time: string | null }
interface Override { menu_item_id: number; date: string; final_qty: number; reason: string }
interface Store { demo: boolean; nextId: number; kitchen: Kitchen; menu: MenuItem[]; orders: Order[]; logs: LogRow[]; overrides: Override[]; approved: string[] }

const KEY = "dapurpresisi.demo.v1";

function seed(): Store {
  const menu: MenuItem[] = [
    { id: 1, kitchen_id: 1, name: "Chicken Rice", recipe: "1 whole chicken (about 1.2 kg), 150 g rice, 1 egg, 1/2 cucumber (60 g), 5 g salt", cost_per_portion: 12000, min_batch: 1, active: true, track_trends: false, trend_keyword: null },
    { id: 2, kitchen_id: 1, name: "Nasi Goreng", recipe: "150 g rice, 1 egg, 1 shallot (15 g), 1 clove garlic (3 g), 2 tsp chili paste (10 g), 1 tbsp oil (15 ml), 2 g salt", cost_per_portion: 10000, min_batch: 5, active: true, track_trends: false, trend_keyword: null },
    { id: 3, kitchen_id: 1, name: "Soto Ayam", recipe: "150 g chicken breast, 15 g rice vermicelli, 1 l broth, 1 shallot (15 g), 1 clove garlic (3 g), 5 g salt", cost_per_portion: 13000, min_batch: 1, active: true, track_trends: false, trend_keyword: null },
  ];
  const base = [48, 26, 20];
  let s = 7;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const logs: LogRow[] = [];
  for (let i = 28; i >= 1; i--) {
    const date = daysAgo(i);
    const wd = parse(date).getDay();
    if (wd === 0) continue;
    const dayFactor = wd === 5 ? 1.25 : wd === 6 ? 1.1 : 1;
    const over = i > 21 ? 1.3 : 1.12; // first week = baseline week, before the app
    menu.forEach((m, k) => {
      const demand = Math.round(base[k] * dayFactor * (0.85 + 0.3 * rnd()));
      const produced = Math.round(base[k] * dayFactor * over);
      const sold = Math.min(demand, produced);
      const soldOut = demand > produced;
      logs.push({ menu_item_id: m.id, date, produced, sold, leftover: produced - sold, sold_out: soldOut, sold_out_time: soldOut ? "13:30" : null });
    });
  }
  const tomorrow = tomorrowStr();
  const orders: Order[] = [30, 15, 12].map((qty, k) => ({ id: 100 + k, menu_item_id: k + 1, date: tomorrow, qty, customer: null, note: "demo order" }));
  return {
    demo: true, nextId: 1000,
    kitchen: { id: 1, name: "Warung Demo", buffer_pct: 0.1, operating_days: "0,1,2,3,4,5", currency: "Rp", app_start_date: null },
    menu, orders, logs, overrides: [], approved: [],
  };
}

let cache: Store | null = null;
function get(): Store {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { cache = JSON.parse(raw) as Store; return cache; }
  } catch { /* storage blocked or corrupt: fall back to seed */ }
  cache = seed();
  commit();
  return cache;
}
function commit() {
  try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* storage unavailable */ }
}

/** Remove all sample data and start with an empty kitchen. */
export function clearDemoData() {
  const st = get();
  st.demo = false; st.menu = []; st.orders = []; st.logs = []; st.overrides = []; st.approved = [];
  commit();
}
/** Restore the sample data. */
export function resetDemoData() { cache = seed(); commit(); }

// ---- calculations ----
function summarize(from: string, to: string): ResultsSummary {
  const st = get();
  const cost = new Map(st.menu.map(m => [m.id, m.cost_per_portion] as const));
  const logs = st.logs.filter(l => inRange(l.date, from, to));
  const produced = sum(logs.map(l => l.produced));
  const leftover = sum(logs.map(l => l.leftover));

  // Baseline = the first 7 days of history (before the app guided production).
  const first = st.logs.reduce<string | null>((a, l) => (a === null || l.date < a ? l.date : a), null);
  const baselineEnd = first ? shift(first, 7) : null;
  const baseRows = baselineEnd ? st.logs.filter(l => l.date < baselineEnd) : [];
  const baseProduced = sum(baseRows.map(l => l.produced));
  const basePct = baseProduced ? sum(baseRows.map(l => l.leftover)) / baseProduced : null;

  // Cost avoided = (baseline leftover % - current leftover %) x portions produced x avg cost per portion.
  const after = baselineEnd ? logs.filter(l => l.date >= baselineEnd) : [];
  const afterProduced = sum(after.map(l => l.produced));
  const afterPct = afterProduced ? sum(after.map(l => l.leftover)) / afterProduced : 0;
  const avgCost = afterProduced ? sum(after.map(l => l.produced * (cost.get(l.menu_item_id) ?? 0))) / afterProduced : 0;
  const avoided = basePct !== null && afterProduced ? Math.max(0, basePct - afterPct) * afterProduced * avgCost : 0;

  const end = to < todayStr() ? to : todayStr();
  let expected = 0;
  for (let d = from; d <= end; d = shift(d, 1)) if (parse(d).getDay() !== 0) expected++;
  const logged = new Set(logs.filter(l => parse(l.date).getDay() !== 0).map(l => l.date)).size;

  return {
    leftover_pct: produced ? leftover / produced : 0,
    total_produced: produced, total_sold: sum(logs.map(l => l.sold)), total_leftover: leftover,
    waste_cost: sum(logs.map(l => l.leftover * (cost.get(l.menu_item_id) ?? 0))),
    estimated_cost_avoided: avoided, baseline_leftover_pct: basePct,
    stockouts: logs.filter(l => l.sold_out).length,
    completeness_pct: expected ? Math.min(1, logged / expected) : 0,
    currency: st.kitchen.currency,
  };
}

function planFor(date: string): PlanResponse {
  const st = get();
  const wd = parse(date).getDay();
  const confirmedOn = (id: number, d: string) => sum(st.orders.filter(o => o.menu_item_id === id && o.date === d).map(o => o.qty));
  const cards: PlanCard[] = st.menu.filter(m => m.active).map(m => {
    const confirmed = confirmedOn(m.id, date);
    const hist = st.logs.filter(l => l.menu_item_id === m.id && l.date < date).sort((a, b) => (a.date < b.date ? 1 : -1));
    const demand = (l: LogRow) => Math.max(0, Math.round(l.sold * (l.sold_out ? 1.1 : 1)) - confirmedOn(m.id, l.date));
    const same = hist.filter(l => parse(l.date).getDay() === wd).slice(0, 4);
    const used = same.length >= 2 ? same : hist.slice(0, 3);
    const extra = used.length ? Math.round(sum(used.map(demand)) / used.length) : 0;
    const buffer = Math.ceil((confirmed + extra) * st.kitchen.buffer_pct);
    const batch = Math.max(1, m.min_batch);
    const recommended = Math.ceil((confirmed + extra + buffer) / batch) * batch;
    const reason = !used.length ? "No history yet - log a few days first."
      : same.length >= 2 ? `Based on the last ${same.length} ${DAY_NAMES[wd]}.`
      : `Based on your ${used.length} most recent days.`;
    const ov = [...st.overrides].reverse().find(o => o.menu_item_id === m.id && o.date === date);
    return {
      menu_item_id: m.id, menu_item_name: m.name, date, confirmed_orders: confirmed, estimated_extra: extra,
      buffer_qty: buffer, recommended, min_batch: m.min_batch,
      confidence: same.length >= 4 ? "High" : same.length >= 2 ? "Medium" : "Low",
      reason: batch > 1 && recommended !== confirmed + extra + buffer ? `${reason} Rounded up to batches of ${batch}.` : reason,
      engine: "average", trend_velocity: null, recommendation_id: m.id, final_qty: ov ? ov.final_qty : null,
    };
  });
  return { kitchen_id: 1, date, buffer_pct: st.kitchen.buffer_pct, cards };
}

// ---- router ----
function route(method: string, p: string, q: URLSearchParams, body: Record<string, unknown>): unknown {
  const st = get();
  const nameOf = (id: number) => st.menu.find(m => m.id === id)?.name ?? `Dish ${id}`;

  if (p === "/auth/register" || p === "/auth/login") return { access_token: "demo", token_type: "bearer", user_id: 1, kitchen_id: 1, role: "owner" };
  if (p === "/auth/me") return { id: 1, kitchen_id: 1, email: "demo@example.com", phone: null, name: "Demo", role: "owner" };

  if (p === "/auth/kitchen" || p === "/kitchen") {
    if (method === "PATCH") {
      const k = st.kitchen;
      if (typeof body.name === "string") k.name = body.name;
      if (typeof body.buffer_pct === "number") k.buffer_pct = Math.min(1, Math.max(0, body.buffer_pct));
      if (typeof body.operating_days === "string") k.operating_days = body.operating_days;
      if (typeof body.currency === "string") k.currency = body.currency;
      commit();
    }
    return st.kitchen;
  }

  if (p === "/menu" && method === "GET") return st.menu.filter(m => m.active || q.get("include_inactive") === "true");
  if (p === "/menu" && method === "POST") {
    const name = String(body.name ?? "").trim();
    if (!name) throw new ApiError("Dish name is required", 422);
    const item: MenuItem = {
      id: st.nextId++, kitchen_id: 1, name, recipe: String(body.recipe ?? ""),
      cost_per_portion: Math.max(0, Number(body.cost_per_portion) || 0),
      min_batch: Math.max(1, Math.round(Number(body.min_batch) || 1)), active: true,
      track_trends: Boolean(body.track_trends), trend_keyword: body.trend_keyword ? String(body.trend_keyword) : null,
    };
    st.menu.push(item); commit(); return item;
  }
  const menuId = /^\/menu\/(\d+)$/.exec(p);
  if (menuId) {
    const item = st.menu.find(m => m.id === Number(menuId[1]));
    if (!item) throw new ApiError("Dish not found", 404);
    if (method === "DELETE") { item.active = false; commit(); return {}; }
    if (method === "PATCH") {
      if (typeof body.name === "string") item.name = body.name;
      if (typeof body.recipe === "string") item.recipe = body.recipe;
      if (typeof body.cost_per_portion === "number") item.cost_per_portion = Math.max(0, body.cost_per_portion);
      if (typeof body.min_batch === "number") item.min_batch = Math.max(1, Math.round(body.min_batch));
      if (typeof body.active === "boolean") item.active = body.active;
      commit();
    }
    return item;
  }

  if (p === "/orders/totals") {
    const date = q.get("date") ?? tomorrowStr();
    return st.menu.filter(m => m.active)
      .map(m => ({ menu_item_id: m.id, menu_item_name: m.name, total_qty: sum(st.orders.filter(o => o.menu_item_id === m.id && o.date === date).map(o => o.qty)) }))
      .filter(t => t.total_qty > 0);
  }
  if (p === "/orders" && method === "GET") { const date = q.get("date"); return st.orders.filter(o => !date || o.date === date); }
  if (p === "/orders" && method === "POST") {
    const menuItemId = Number(body.menu_item_id);
    const qty = Math.round(Number(body.qty));
    if (!st.menu.some(m => m.id === menuItemId)) throw new ApiError("Pick a dish first", 422);
    if (!(qty >= 0)) throw new ApiError("Quantity must be 0 or more", 422);
    const o: Order = { id: st.nextId++, menu_item_id: menuItemId, date: String(body.date ?? tomorrowStr()), qty, customer: body.customer ? String(body.customer) : null, note: body.note ? String(body.note) : null };
    st.orders.push(o); commit(); return o;
  }
  const orderId = /^\/orders\/(\d+)$/.exec(p);
  if (orderId && method === "DELETE") { st.orders = st.orders.filter(o => o.id !== Number(orderId[1])); commit(); return {}; }

  if (p === "/plan/override" && method === "POST") {
    const date = String(body.date ?? todayStr());
    st.overrides.push({ menu_item_id: Number(body.menu_item_id), date, final_qty: Math.max(0, Math.round(Number(body.final_qty) || 0)), reason: String(body.reason ?? "other") });
    commit(); return { id: st.overrides.length };
  }
  const approve = /^\/plan\/(\d{4}-\d{2}-\d{2})\/approve$/.exec(p);
  if (approve && method === "POST") { if (!st.approved.includes(approve[1])) st.approved.push(approve[1]); commit(); return planFor(approve[1]); }
  const planDate = /^\/plan\/(\d{4}-\d{2}-\d{2})$/.exec(p);
  if (planDate) return planFor(planDate[1]);

  if (p === "/logs" && method === "POST") {
    const date = String(body.date ?? todayStr());
    const entries = (body.entries ?? []) as Array<{ menu_item_id: number; produced: number; sold: number; leftover: number; sold_out_flag: boolean; sold_out_time: string | null }>;
    const warnings: { menu_item_id: number; message: string }[] = [];
    let saved = 0;
    for (const e of entries) {
      if (e.produced === 0 && e.sold === 0 && e.leftover === 0) continue; // untouched row = not logged
      st.logs = st.logs.filter(l => !(l.menu_item_id === e.menu_item_id && l.date === date));
      st.logs.push({ menu_item_id: e.menu_item_id, date, produced: e.produced, sold: e.sold, leftover: e.leftover, sold_out: e.sold_out_flag, sold_out_time: e.sold_out_flag ? e.sold_out_time : null });
      saved++;
      if (e.sold + e.leftover !== e.produced) warnings.push({ menu_item_id: e.menu_item_id, message: `${nameOf(e.menu_item_id)}: sold + leftover (${e.sold}+${e.leftover}) does not match produced (${e.produced}).` });
    }
    commit(); return { saved, warnings };
  }
  if (p === "/logs" && method === "GET") {
    const date = q.get("date");
    return st.logs.filter(l => !date || l.date === date).map(l => ({ id: 0, menu_item_id: l.menu_item_id, date: l.date, produced: l.produced, sold: l.sold, leftover: l.leftover, sold_out_flag: l.sold_out, sold_out_time: l.sold_out_time }));
  }

  if (p === "/status") {
    const s: DayStatus = { plan: st.approved.includes(tomorrowStr()) ? "approved" : "pending", log: st.logs.some(l => l.date === todayStr()) ? "done" : "pending", demo: st.demo };
    return s;
  }

  const from = q.get("date_from") ?? daysAgo(6);
  const to = q.get("date_to") ?? todayStr();
  if (p === "/results/summary") return summarize(from, to);
  if (p === "/results/leftover-timeseries") {
    const byDate = new Map<string, { produced: number; leftover: number }>();
    for (const l of st.logs.filter(x => inRange(x.date, from, to))) {
      const cur = byDate.get(l.date) ?? { produced: 0, leftover: 0 };
      cur.produced += l.produced; cur.leftover += l.leftover; byDate.set(l.date, cur);
    }
    return [...byDate.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, v]) => ({ date, leftover_pct: v.produced ? v.leftover / v.produced : 0 }));
  }
  if (p === "/results/by-dish") {
    return st.menu.map(m => {
      const rows = st.logs.filter(l => l.menu_item_id === m.id && inRange(l.date, from, to));
      const produced = sum(rows.map(l => l.produced)); const leftover = sum(rows.map(l => l.leftover));
      return { menu_item_id: m.id, menu_item_name: m.name, total_leftover: leftover, total_produced: produced, leftover_pct: produced ? leftover / produced : 0, waste_cost: leftover * m.cost_per_portion };
    }).filter(d => d.total_produced > 0).sort((a, b) => b.total_leftover - a.total_leftover);
  }

  if (p.startsWith("/imports/")) return { imported: 0, skipped: 0, errors: ["CSV import is not available in the offline demo."] };
  if (p === "/ml/status" || p === "/ml/train") return { active: false, engine_in_use: "average", version: null, n_samples: st.logs.length, metrics: null };
  if (p.startsWith("/trends/")) return { items: 0, results: [], search_velocity: 1, social_velocity: 1 };
  return {};
}

export async function api<T = unknown>(path: string, opts: Omit<RequestInit, "body"> & { body?: unknown } = {}): Promise<T> {
  const url = new URL(path, "http://local");
  const method = (opts.method ?? "GET").toUpperCase();
  const body = (opts.body ?? {}) as Record<string, unknown>;
  return route(method, url.pathname, url.searchParams, body) as T;
}

export async function downloadWithAuth(path: string, filename: string): Promise<void> {
  if (path.includes("export.pdf")) { window.print(); return; } // browser "Save as PDF"
  const q = new URL(path, "http://local").searchParams;
  const from = q.get("date_from") ?? "0000-00-00";
  const to = q.get("date_to") ?? "9999-99-99";
  const st = get();
  const names = new Map(st.menu.map(m => [m.id, m.name] as const));
  const rows = st.logs.filter(l => inRange(l.date, from, to))
    .map(l => [l.date, `"${names.get(l.menu_item_id) ?? l.menu_item_id}"`, l.produced, l.sold, l.leftover, l.sold_out ? "yes" : "no"].join(","));
  const blob = new Blob([["date,dish,produced,sold,leftover,sold_out", ...rows].join("\n")], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = filename; a.click();
  URL.revokeObjectURL(a.href);
}