import { api } from "@/lib/api";

export const UNITS = ["g", "kg", "ml", "l", "tsp", "tbsp", "cup", "pcs"] as const;
export type Unit = (typeof UNITS)[number];
export type Dim = "mass" | "volume" | "count";

const INFO: Record<Unit, { dim: Dim; factor: number }> = {
  g: { dim: "mass", factor: 1 },
  kg: { dim: "mass", factor: 1000 },
  ml: { dim: "volume", factor: 1 },
  l: { dim: "volume", factor: 1000 },
  tsp: { dim: "volume", factor: 5 },
  tbsp: { dim: "volume", factor: 15 },
  cup: { dim: "volume", factor: 240 },
  pcs: { dim: "count", factor: 1 },
};

export const UNIT_LABEL: Record<Unit, string> = {
  g: "g", kg: "kg", ml: "ml", l: "l",
  tsp: "tsp (5 ml)", tbsp: "tbsp (15 ml)", cup: "cup (240 ml)", pcs: "pcs",
};

const DEFAULT_BUY_UNIT: Record<Dim, Unit> = { mass: "kg", volume: "l", count: "pcs" };
const DIM_WORD: Record<Dim, string> = { mass: "weight", volume: "volume", count: "count" };

export const sameDim = (a: Unit, b: Unit) => INFO[a].dim === INFO[b].dim;
export const defaultBuyUnit = (u: Unit): Unit => DEFAULT_BUY_UNIT[INFO[u].dim];

// ---- server shapes ----
export interface IngredientRow {
  id: number; name: string; qty: number; unit: Unit; prep_loss_pct: number;
  buy_price: number; buy_qty: number; buy_unit: Unit; cost_per_portion: number; cost_share: number;
}
export interface DishCosting { menu_item_id: number; name: string; cost_per_portion: number; ingredients: IngredientRow[] }
export interface DishSummary {
  menu_item_id: number; name: string; min_batch: number; cost_per_portion: number;
  ingredient_count: number; top_driver: string | null; top_share: number;
}
export interface KnownIngredient { name: string; unit: Unit; buy_price: number; buy_qty: number; buy_unit: Unit }
export interface CostingOverview { dishes: DishSummary[]; known_ingredients: KnownIngredient[] }

// ---- editor draft (empty string = untouched, so fields never start at 0) ----
export interface DraftIngredient {
  key: string; name: string; qty: number | ""; unit: Unit; loss_pct: number | "";
  buy_price: number | ""; buy_qty: number | ""; buy_unit: Unit;
}

let seq = 0;
export const blankIngredient = (): DraftIngredient => ({
  key: `i${++seq}-${Date.now().toString(36)}`,
  name: "", qty: "", unit: "g", loss_pct: "", buy_price: "", buy_qty: 1, buy_unit: "kg",
});

const num = (v: number | ""): number => {
  const n = v === "" ? 0 : Number(v);
  return Number.isFinite(n) ? n : 0;
};

export const isBlank = (d: DraftIngredient) => !d.name.trim() && d.qty === "" && d.buy_price === "";

export function toDraft(r: IngredientRow): DraftIngredient {
  return {
    key: `s${r.id}-${++seq}`,
    name: r.name, qty: r.qty, unit: r.unit,
    loss_pct: r.prep_loss_pct > 0 ? Math.round(r.prep_loss_pct * 10000) / 100 : "",
    buy_price: r.buy_price > 0 ? r.buy_price : "",
    buy_qty: r.buy_qty, buy_unit: r.buy_unit,
  };
}

const toWire = (d: DraftIngredient) => ({
  name: d.name.trim(), qty: num(d.qty), unit: d.unit,
  prep_loss_pct: num(d.loss_pct) / 100,
  buy_price: num(d.buy_price), buy_qty: num(d.buy_qty), buy_unit: d.buy_unit,
});

export const serialize = (rows: DraftIngredient[]) =>
  JSON.stringify(
    rows.filter((r) => !isBlank(r)).map((r) => [r.name.trim(), r.qty, r.unit, r.loss_pct, r.buy_price, r.buy_qty, r.buy_unit]),
  );

export interface Line { ok: boolean; error?: string; warn?: string; cost: number; rawBase: number; dim: Dim }

export function computeLine(d: DraftIngredient): Line {
  const dim = INFO[d.unit].dim;
  const none = { cost: 0, rawBase: 0, dim };
  if (!d.name.trim()) return { ok: false, error: "Add a name.", ...none };
  const qty = num(d.qty);
  if (!(qty > 0)) return { ok: false, error: "Add the amount used in one portion.", ...none };
  if (INFO[d.buy_unit].dim !== dim) {
    return { ok: false, error: `Used in ${d.unit} but bought in ${d.buy_unit}. Pick a ${DIM_WORD[dim]} unit for the purchase.`, ...none };
  }
  const buyQty = num(d.buy_qty);
  if (!(buyQty > 0)) return { ok: false, error: "Say how much one purchase holds, for example 1 kg.", ...none };
  const loss = num(d.loss_pct) / 100;
  if (loss < 0 || loss > 0.9) return { ok: false, error: "Trim loss must be between 0 and 90%.", ...none };

  const raw = (qty * INFO[d.unit].factor) / (1 - loss);
  const price = num(d.buy_price);
  const cost = (raw / (buyQty * INFO[d.buy_unit].factor)) * price;
  return { ok: true, warn: price > 0 ? undefined : "No price yet, so this counts as zero.", cost, rawBase: raw, dim };
}

export function formatBase(v: number, dim: Dim): string {
  const r = (x: number) => (x >= 100 ? Math.round(x) : Math.round(x * 100) / 100).toLocaleString();
  if (dim === "mass") return v >= 1000 ? `${r(v / 1000)} kg` : `${r(v)} g`;
  if (dim === "volume") return v >= 1000 ? `${r(v / 1000)} l` : `${r(v)} ml`;
  return `${Math.ceil(v - 1e-9).toLocaleString()} pcs`;
}

// ---- API ----
export const getOverview = () => api<CostingOverview>("/menu/costing");
export const getDish = (id: number) => api<DishCosting>(`/menu/${id}/ingredients`);
export const saveDish = (id: number, rows: DraftIngredient[]) =>
  api<DishCosting>(`/menu/${id}/ingredients`, {
    method: "PUT",
    body: { ingredients: rows.filter((r) => !isBlank(r)).map(toWire) },
  });