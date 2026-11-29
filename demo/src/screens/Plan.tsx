import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, tomorrowStr, type PlanCard, type PlanResponse } from "@/lib/api";

const REASONS = ["event", "rain", "promo", "other"];

export function Plan() {
  const [date, setDate] = useState(tomorrowStr());
  const [plan, setPlan] = useState<PlanResponse | null>(null);
  const [qty, setQty] = useState<Record<number, number>>({});
  const [approved, setApproved] = useState(false);

  async function load() {
    setApproved(false);
    const p = await api<PlanResponse>("/plan/" + date);
    setPlan(p);
    const q: Record<number, number> = {}; p.cards.forEach(c => { q[c.menu_item_id] = c.recommended; }); setQty(q);
  }
  useEffect(() => { load(); }, [date]);

  async function saveEdit(c: PlanCard, reason: string) {
    await api("/plan/override", { method: "POST", body: { menu_item_id: c.menu_item_id, final_qty: qty[c.menu_item_id] ?? c.recommended, reason, date } });
  }
  async function approve() { await api("/plan/" + date + "/approve", { method: "POST" }); setApproved(true); }

  const confidenceVariant = (c: string) => c === "High" ? "default" : c === "Medium" ? "secondary" : "destructive";

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Tomorrow's Plan</h1>
      <Card><CardContent className="pt-6"><div className="flex flex-col gap-1"><Label>Date</Label><Input type="date" value={date} onChange={e => setDate(e.target.value)} /></div></CardContent></Card>
      {(plan?.cards || []).map(c => (
        <Card key={c.menu_item_id}><CardContent className="flex flex-col gap-2 pt-6">
          <div className="flex items-center justify-between"><b>{c.menu_item_name}</b><Badge variant={confidenceVariant(c.confidence)}>{c.confidence}</Badge></div>
          <Row label="Confirmed orders" value={c.confirmed_orders} />
          <Row label="Estimated extra demand" value={c.estimated_extra} />
          <Row label="Buffer" value={c.buffer_qty} />
          <Row label="Recommended" value={<b>{c.recommended}</b>} />
          {c.trend_velocity != null && <Row label="Trend velocity" value={c.trend_velocity + "x"} />}
          <div className="flex items-center justify-center gap-2">
            <Button variant="outline" size="lg" onClick={() => setQty({ ...qty, [c.menu_item_id]: Math.max(0, (qty[c.menu_item_id] ?? c.recommended) - 1) })}>−</Button>
            <Input className="w-24 text-center text-lg font-bold" type="number" value={qty[c.menu_item_id] ?? c.recommended} onChange={e => setQty({ ...qty, [c.menu_item_id]: Math.max(0, +e.target.value || 0) })} />
            <Button variant="outline" size="lg" onClick={() => setQty({ ...qty, [c.menu_item_id]: (qty[c.menu_item_id] ?? c.recommended) + 1 })}>+</Button>
          </div>
          <p className="text-xs text-muted-foreground">Reason: {c.reason} <Badge variant="secondary">{c.engine}</Badge></p>
          <SaveEdit c={c} onSave={saveEdit} />
        </CardContent></Card>
      ))}
      {plan && plan.cards.length === 0 && <p className="text-muted-foreground">No active dishes.</p>}
      <Button size="lg" className="h-14 text-lg" onClick={approve}>Approve Plan</Button>
      {approved && <p className="text-sm text-primary">Plan approved ✓</p>}
    </div>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return <div className="flex justify-between text-sm"><span className="text-muted-foreground">{label}</span>{value}</div>;
}

function SaveEdit({ c, onSave }: { c: PlanCard; onSave: (c: PlanCard, reason: string) => void }) {
  const [reason, setReason] = useState("other");
  return (
    <div className="flex items-end gap-2">
      <div className="flex-1"><Label className="text-xs">Edit reason</Label>
        <Select value={reason} onValueChange={(v) => setReason(v ?? "other")}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{REASONS.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent></Select>
      </div>
      <Button variant="secondary" onClick={() => onSave(c, reason)}>Save edit</Button>
    </div>
  );
}
