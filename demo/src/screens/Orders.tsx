import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, tomorrowStr, type MenuItem, type OrderTotal } from "@/lib/api";

export function Orders() {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [date, setDate] = useState(tomorrowStr());
  const [menuItem, setMenuItem] = useState("");
  const [qty, setQty] = useState(1);
  const [customer, setCustomer] = useState("");
  const [note, setNote] = useState("");
  const [totals, setTotals] = useState<OrderTotal[]>([]);

  useEffect(() => { api<MenuItem[]>("/menu").then(m => { setItems(m); if (m[0]) setMenuItem(String(m[0].id)); }); }, []);
  const refresh = () => api<OrderTotal[]>("/orders/totals?date=" + date).then(setTotals).catch(() => setTotals([]));
  useEffect(() => { refresh(); }, [date]);

  async function add() {
    await api("/orders", { method: "POST", body: { menu_item_id: +menuItem, date, qty, customer: customer || null, note: note || null } });
    setQty(1); setCustomer(""); setNote(""); refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Confirmed orders</h1>
      <Card><CardContent className="flex flex-col gap-3 pt-6">
        <div className="flex flex-col gap-1"><Label>Date</Label><Input type="date" value={date} onChange={e => setDate(e.target.value)} /></div>
        <div className="flex flex-col gap-1"><Label>Dish</Label>
          <Select value={menuItem} onValueChange={(v) => setMenuItem(v ?? "")}><SelectTrigger><SelectValue placeholder="Dish" /></SelectTrigger><SelectContent>{items.map(m => <SelectItem key={m.id} value={String(m.id)}>{m.name}</SelectItem>)}</SelectContent></Select>
        </div>
        <div className="flex flex-col gap-1"><Label>Quantity</Label><Input type="number" min={0} value={qty} onChange={e => setQty(+e.target.value)} /></div>
        <div className="flex flex-col gap-1"><Label>Customer (optional)</Label><Input value={customer} onChange={e => setCustomer(e.target.value)} /></div>
        <div className="flex flex-col gap-1"><Label>Note (optional)</Label><Input value={note} onChange={e => setNote(e.target.value)} /></div>
        <Button onClick={add} disabled={!menuItem}>Add order</Button>
      </CardContent></Card>
      <h2 className="text-lg font-semibold">Totals for date</h2>
      <Card><CardContent className="pt-6">
        {totals.map(t => <div key={t.menu_item_id} className="flex justify-between py-1"><span>{t.menu_item_name}</span><b>{t.total_qty}</b></div>)}
        {totals.length === 0 && <p className="text-muted-foreground">None.</p>}
      </CardContent></Card>
    </div>
  );
}
