import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { api, todayStr, type MenuItem } from "@/lib/api";

interface Row { produced: number; sold: number; leftover: number; sold_out: boolean; sold_out_time: string }

export function LogToday() {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [date, setDate] = useState(todayStr());
  const [rows, setRows] = useState<Record<number, Row>>({});
  const [warnings, setWarnings] = useState<{ menu_item_id: number; message: string }[]>([]);
  const [saved, setSaved] = useState<number | null>(null);

  useEffect(() => { api<MenuItem[]>("/menu").then(m => { setItems(m); const r: Record<number, Row> = {}; m.forEach(x => { r[x.id] = { produced: 0, sold: 0, leftover: 0, sold_out: false, sold_out_time: "" }; }); setRows(r); }); }, []);
  const set = (id: number, patch: Partial<Row>) => setRows({ ...rows, [id]: { ...rows[id], ...patch } });

  async function submit() {
    const entries = items.map(m => ({ menu_item_id: m.id, produced: rows[m.id]?.produced || 0, sold: rows[m.id]?.sold || 0, leftover: rows[m.id]?.leftover || 0, sold_out_flag: rows[m.id]?.sold_out || false, sold_out_time: rows[m.id]?.sold_out_time || null }));
    const res = await api<{ saved: number; warnings: { menu_item_id: number; message: string }[] }>("/logs", { method: "POST", body: { date, entries } });
    setWarnings(res.warnings || []); setSaved(res.saved);
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Log Today</h1>
      <Card><CardContent className="pt-6"><div className="flex flex-col gap-1"><Label>Date</Label><Input type="date" value={date} onChange={e => setDate(e.target.value)} /></div></CardContent></Card>
      {items.map(m => { const r = rows[m.id] || { produced: 0, sold: 0, leftover: 0, sold_out: false, sold_out_time: "" }; return (
        <Card key={m.id}><CardContent className="flex flex-col gap-2 pt-6"><b>{m.name}</b>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Produced</Label><Input type="number" min={0} value={r.produced} onChange={e => set(m.id, { produced: +e.target.value || 0 })} /></div>
            <div><Label>Sold</Label><Input type="number" min={0} value={r.sold} onChange={e => set(m.id, { sold: +e.target.value || 0 })} /></div>
            <div><Label>Leftover</Label><Input type="number" min={0} value={r.leftover} onChange={e => set(m.id, { leftover: +e.target.value || 0 })} /></div>
            <div className="flex items-end"><label className="flex items-center gap-2 pb-3 text-sm"><Checkbox checked={r.sold_out} onCheckedChange={v => set(m.id, { sold_out: !!v })} /> Sold out?</label></div>
          </div>
          <div><Label>Sold out at</Label><Input type="time" value={r.sold_out_time} onChange={e => set(m.id, { sold_out_time: e.target.value })} /></div>
          {r.sold + r.leftover !== r.produced && <p className="text-xs text-amber-600">Sold + Leftover ({r.sold}+{r.leftover}) doesn't match Produced ({r.produced}).</p>}
        </CardContent></Card>); })}
      <Button size="lg" className="h-14 text-lg" onClick={submit} disabled={items.length === 0}>Submit</Button>
      {warnings.map((w, i) => <div key={i} className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-700">{w.message}</div>)}
      {saved != null && <p className="text-sm text-primary">Saved {saved} {warnings.length ? `with ${warnings.length} warning(s)` : "— Sold + Leftover matches Produced."}</p>}
    </div>
  );
}
