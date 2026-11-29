// MUI X Charts — installed via `npm i @mui/x-charts`; API confirmed with `mui-mcp.useMuiDocs/fetchDocs`.
import { BarChart } from "@mui/x-charts/BarChart";
import { LineChart } from "@mui/x-charts/LineChart";

export interface TimePoint { date: string; leftover_pct: number }
export interface DishStat { menu_item_name: string; total_leftover: number; total_produced: number; leftover_pct: number }

const PURITY_PRIMARY = "#4318FF";
const PURITY_TEAL = "#4FD1C5";
const PURITY_GREEN = "#48BB78";
const PURITY_ORANGE = "#F6AD55";

/** Leftover % over time (line + area). */
export function LeftoverLineChart({ data, height = 300 }: { data: TimePoint[]; height?: number }) {
  return (
    <LineChart
      height={height}
      xAxis={[{ data: data.map(d => d.date), scaleType: "band" }]}
      series={[{ data: data.map(d => Math.round(d.leftover_pct * 1000) / 10), label: "Leftover %", color: PURITY_PRIMARY, area: true, showMark: true }]}
      yAxis={[{ label: "Leftover %", min: 0 }]}
      grid={{ horizontal: true }}
    />
  );
}

/** Per-dish produced vs leftover (grouped bar). */
export function DishBarChart({ data, height = 300 }: { data: DishStat[]; height?: number }) {
  return (
    <BarChart
      height={height}
      xAxis={[{ data: data.map(d => d.menu_item_name), scaleType: "band" }]}
      series={[
        { data: data.map(d => d.total_produced), label: "Produced", color: PURITY_TEAL },
        { data: data.map(d => d.total_leftover), label: "Leftover", color: PURITY_ORANGE },
      ]}
      yAxis={[{ label: "Portions", min: 0 }]}
      grid={{ horizontal: true }}
    />
  );
}

/** Simple sales/cost-avoided style bar. */
export function StatBarChart({ data, height = 300, label = "Value", color = PURITY_GREEN }: { data: { x: string; y: number }[]; height?: number; label?: string; color?: string }) {
  return (
    <BarChart
      height={height}
      xAxis={[{ data: data.map(d => d.x), scaleType: "band" }]}
      series={[{ data: data.map(d => d.y), label, color }]}
      yAxis={[{ min: 0 }]}
      grid={{ horizontal: true }}
    />
  );
}
