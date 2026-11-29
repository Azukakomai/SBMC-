import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { fmt, api, type MenuItem } from "@/lib/api";

const empty = { name: "", recipe: "", cost_per_portion: 0, min_batch: 1, track_trends: false, trend_keyword: "" };

export function Menu() {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [form, setForm] = useState({ ...empty });
  const load = () => api<MenuItem[]>("/menu").then(setItems).catch(() => {});
  useEffect(() => { load(); }, []);

  async function add() {
    if (!form.name.trim()) return;
    await api("/menu", { method: "POST", body: { ...form, trend_keyword: form.trend_keyword || null, cost_per_portion: +form.cost_per_portion || 0, min_batch: +form.min_batch || 1 } });
    setForm({ ...empty }); load();
  }
  async function remove(id: number) { await api("/menu/" + id, { method: "DELETE" }); load(); }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Menu</h1>
      <div className="flex flex-col gap-2">
        {items.map(m => (
          <Card key={m.id}><CardContent className="flex flex-col gap-2 pt-6">
            <div className="flex items-center justify-between"><b>{m.name}</b><span className="text-sm text-muted-foreground">{fmt(m.cost_per_portion)} · batch {m.min_batch}</span></div>
            {m.recipe && <div className="text-sm text-muted-foreground">{m.recipe}</div>}
            {m.track_trends && <Badge variant="secondary">trends: {m.trend_keyword || m.name}</Badge>}
            <Button variant="secondary" size="sm" onClick={() => remove(m.id)}>Remove</Button>
          </CardContent></Card>
        ))}
        {items.length === 0 && <p className="text-muted-foreground">No dishes yet.</p>}
      </div>
      <Card><CardHeader><CardTitle>Add dish</CardTitle></CardHeader><CardContent className="flex flex-col gap-3">
        <div className="flex flex-col gap-1"><Label>Name</Label><Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></div>
        <div className="flex flex-col gap-1"><Label>Ingredients (with measurements, e.g. 150 g rice, 1 egg, 1 tbsp oil)</Label><Input value={form.recipe} onChange={e => setForm({ ...form, recipe: e.target.value })} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1"><Label>Cost per portion</Label><Input type="number" value={form.cost_per_portion} onChange={e => setForm({ ...form, cost_per_portion: +e.target.value })} /></div>
          <div className="flex flex-col gap-1"><Label>Minimum batch</Label><Input type="number" min={1} value={form.min_batch} onChange={e => setForm({ ...form, min_batch: +e.target.value })} /></div>
        </div>
        <label className="flex items-center gap-2 text-sm"><Checkbox checked={form.track_trends} onCheckedChange={v => setForm({ ...form, track_trends: !!v })} /> Track search/social trends</label>
        <div className="flex flex-col gap-1"><Label>Trend keyword (optional)</Label><Input value={form.trend_keyword} onChange={e => setForm({ ...form, trend_keyword: e.target.value })} placeholder="defaults to dish name" /></div>
        <Button onClick={add}>Add dish</Button>
      </CardContent></Card>
    </div>
  );
}
