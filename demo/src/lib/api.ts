// ============================================================
// DEMO build - NO backend, NO ML engine, NO network. Static mocks.
// Keeps the exact same shapes as the real app so screens render.
// Ingredients always include measurements.
// ============================================================
export const API_BASE = "";

export const session = {
  get token() { return "demo"; },
  set token(_v: string) {},
  clear() {},
};

export class ApiError extends Error { status = 0; constructor(message: string) { super(message); } }

const MOCK_MENU = [
  { id: 1, kitchen_id: 1, name: "Chicken Rice", recipe: "1 whole chicken (about 1.2 kg), 150 g rice, 1 egg, 1/2 cucumber (60 g), 5 g salt", cost_per_portion: 12000, min_batch: 1, active: true, track_trends: false, trend_keyword: null },
  { id: 2, kitchen_id: 1, name: "Nasi Goreng", recipe: "150 g rice, 1 egg, 1 shallot (15 g), 1 clove garlic (3 g), 2 tsp chili paste (10 g), 1 tbsp oil (15 ml), 2 g salt", cost_per_portion: 10000, min_batch: 5, active: true, track_trends: true, trend_keyword: "nasi goreng" },
  { id: 3, kitchen_id: 1, name: "Soto Ayam", recipe: "150 g chicken breast, 15 g rice vermicelli, 1 l broth, 1 shallot (15 g), 1 clove garlic (3 g), 5 g salt", cost_per_portion: 13000, min_batch: 1, active: true, track_trends: false, trend_keyword: null },
];

const MOCK_KITCHEN = { id: 1, name: "Warung Demo", buffer_pct: 0.1, operating_days: "0,1,2,3,4,5", currency: "Rp", app_start_date: null };

const MOCK_SUMMARY = { from_date: "", to_date: "", leftover_pct: 0.07, total_produced: 480, total_sold: 446, total_leftover: 34, waste_cost: 408000, estimated_cost_avoided: 1250000, stockouts: 2, completeness_pct: 0.93, currency: "Rp" };

const MOCK_PLAN = {
  kitchen_id: 1, date: "", buffer_pct: 0.1,
  cards: MOCK_MENU.map((m, i) => ({
    menu_item_id: m.id, menu_item_name: m.name, date: "", confirmed_orders: [30, 15, 12][i],
    estimated_extra: [20, 10, 8][i], buffer_qty: [5, 3, 2][i], recommended: [53, 30, 22][i], min_batch: m.min_batch,
    confidence: ["High", "Medium", "Low"][i], reason: ["Based on the last 4 Fridays.", "Based on the last 4 Fridays.", "Based on your 3 most recent days."][i],
    engine: i === 0 ? "ml" : "baseline", trend_velocity: i === 1 ? 1.23 : null, recommendation_id: i + 1,
  })),
};

/** Mock api() - returns canned data; never touches network. */
export async function api<T = unknown>(path: string, _opts: Omit<RequestInit, "body"> & { body?: unknown } = {}): Promise<T> {
  const p = path.split("?")[0];
  if (p.startsWith("/auth/register") || p.startsWith("/auth/login")) return { access_token: "demo", token_type: "bearer", user_id: 1, kitchen_id: 1, role: "owner" } as T;
  if (p === "/auth/me") return { id: 1, kitchen_id: 1, email: "demo@example.com", phone: null, name: "Demo", role: "owner" } as T;
  if (p === "/auth/kitchen" || p === "/kitchen") return MOCK_KITCHEN as T;
  if (p === "/menu" || p.startsWith("/menu/")) return (p === "/menu" ? MOCK_MENU : MOCK_MENU[0]) as T;
  if (p === "/orders" || p === "/orders/totals") return (p === "/orders/totals" ? [{ menu_item_id: 1, menu_item_name: "Chicken Rice", total_qty: 30 }] : []) as T;
  if (p.startsWith("/plan/")) return { ...MOCK_PLAN } as T;
  if (p === "/plan/override") return { id: 1 } as T;
  if (p === "/logs") return { saved: 3, warnings: [] } as T;
  if (p.startsWith("/logs")) return [] as T;
  if (p === "/results/summary") return MOCK_SUMMARY as T;
  if (p.startsWith("/results/leftover-timeseries")) return [{ date: "2026-11-23", leftover_pct: 0.09 }, { date: "2026-11-24", leftover_pct: 0.06 }, { date: "2026-11-25", leftover_pct: 0.08 }, { date: "2026-11-26", leftover_pct: 0.05 }] as T;
  if (p.startsWith("/results/by-dish")) return [{ menu_item_id: 1, menu_item_name: "Chicken Rice", total_leftover: 18, total_produced: 240, leftover_pct: 0.075, waste_cost: 216000 }] as T;
  if (p.startsWith("/imports/")) return { imported: 3, skipped: 0, errors: [] } as T;
  if (p === "/ml/status" || p === "/ml/train") return { active: false, engine_in_use: "baseline", version: null, n_samples: 0, metrics: null } as T;
  if (p.startsWith("/trends/")) return { items: 0, results: [], search_velocity: 1, social_velocity: 1 } as T;
  return {} as T;
}

export async function downloadWithAuth(_path: string, _filename: string): Promise<void> { /* demo: no-op */ }

// ---- types (unchanged) ----
export interface Kitchen { id: number; name: string; buffer_pct: number; operating_days: string; currency: string; app_start_date: string | null }
export interface MenuItem { id: number; kitchen_id: number; name: string; recipe: string; cost_per_portion: number; min_batch: number; active: boolean; track_trends: boolean; trend_keyword: string | null }
export interface PlanCard { menu_item_id: number; menu_item_name: string; date: string; confirmed_orders: number; estimated_extra: number; buffer_qty: number; recommended: number; min_batch: number; confidence: string; reason: string; engine: string; trend_velocity: number | null; recommendation_id: number | null }
export interface PlanResponse { kitchen_id: number; date: string; buffer_pct: number; cards: PlanCard[] }
export interface OrderTotal { menu_item_id: number; menu_item_name: string; total_qty: number }
export interface ResultsSummary { leftover_pct: number; total_produced: number; total_sold: number; total_leftover: number; waste_cost: number; estimated_cost_avoided: number; stockouts: number; completeness_pct: number; currency: string }
export interface DishStat { menu_item_id: number; menu_item_name: string; total_leftover: number; total_produced: number; leftover_pct: number; waste_cost: number }
export interface TimePoint { date: string; leftover_pct: number }
export interface MLStatus { active: boolean; engine_in_use: string; version: number | null; n_samples: number; metrics: Record<string, unknown> | null }

export const fmt = (n: number, cur = "Rp") => cur + " " + Math.round(n || 0).toLocaleString();
export const todayStr = () => new Date().toISOString().slice(0, 10);
export const tomorrowStr = () => { const d = new Date(); d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10); };
export const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };
