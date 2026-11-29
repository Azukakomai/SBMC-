import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, daysAgo, downloadWithAuth, fmt, todayStr, type DishStat, type ResultsSummary, type TimePoint } from "@/lib/api";

export function Results() {
  const [sum, setSum] = useState<ResultsSummary | null>(null);
  const [ts, setTs] = useState<TimePoint[]>([]);
  const [dishes, setDishes] = useState<DishStat[]>([]);
  const from = daysAgo(6), to = todayStr();
  const cur = sum?.currency || "Rp";

  useEffect(() => {
    api<ResultsSummary>(`/results/summary?date_from=${from}&date_to=${to}`).then(setSum).catch(() => {});
    api<TimePoint[]>(`/results/leftover-timeseries?date_from=${daysAgo(30)}&date_to=${to}`).then(setTs).catch(() => {});
    api<DishStat[]>(`/results/by-dish?date_from=${from}&date_to=${to}`).then(setDishes).catch(() => {});
  }, []);


  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Results</h1>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat n={((sum?.leftover_pct || 0) * 100).toFixed(1) + "%"} l="Leftover %" />
        <Stat n={fmt(sum?.estimated_cost_avoided || 0, cur)} l="Cost avoided" />
        <Stat n={String(sum?.stockouts || 0)} l="Stockouts" />
        <Stat n={((sum?.completeness_pct || 0) * 100).toFixed(0) + "%"} l="Complete logs" />
      </div>
      <Card><CardHeader><CardTitle className="text-base">Leftover % over time</CardTitle></CardHeader><CardContent className="flex flex-col gap-1">
        <div className="flex flex-col gap-1">{ts.map(t => <div key={t.date} className="flex items-center gap-2 text-xs"><span className="w-20 text-muted-foreground">{t.date}</span><div className="h-2 flex-1 overflow-hidden rounded bg-muted"><span className="block h-full bg-primary" style={{ width: (t.leftover_pct / Math.max(0.01, ...ts.map(x => x.leftover_pct)) * 100).toFixed(0) + "%" }} /></div><b className="w-10 text-right">{(t.leftover_pct * 100).toFixed(0)}%</b></div>)}</div>
        {ts.length === 0 && <p className="text-muted-foreground">No data.</p>}
      </CardContent></Card>
      <Card><CardHeader><CardTitle className="text-base">Most overproduced</CardTitle></CardHeader><CardContent>
        <Table><TableHeader><TableRow><TableHead>Dish</TableHead><TableHead>Leftover</TableHead><TableHead>%</TableHead></TableRow></TableHeader><TableBody>
          {dishes.map(d => <TableRow key={d.menu_item_id}><TableCell>{d.menu_item_name}</TableCell><TableCell>{d.total_leftover}</TableCell><TableCell>{(d.leftover_pct * 100).toFixed(0)}%</TableCell></TableRow>)}
          {dishes.length === 0 && <TableRow><TableCell colSpan={3} className="text-muted-foreground">No data.</TableCell></TableRow>}
        </TableBody></Table>
      </CardContent></Card>
      <Button variant="secondary" onClick={() => downloadWithAuth(`/results/export.csv?date_from=${from}&date_to=${to}`, "dapurpresisi_weekly.csv")}>Export weekly CSV</Button>
      <Button variant="secondary" onClick={() => downloadWithAuth(`/results/export.pdf?date_from=${from}&date_to=${to}`, "dapurpresisi_weekly.pdf")}>Export weekly PDF</Button>
    </div>
  );
}

function Stat({ n, l }: { n: string; l: string }) {
  return <Card><CardContent className="pt-6 text-center"><div className="text-xl font-bold">{n}</div><div className="text-xs text-muted-foreground">{l}</div></CardContent></Card>;
}
