import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, type Kitchen, type MLStatus } from "@/lib/api";

export function Settings() {
  const [k, setK] = useState<Kitchen | null>(null);
  const [msg, setMsg] = useState("");
  const [csvKind, setCsvKind] = useState("menu");
  const [file, setFile] = useState<File | null>(null);
  const [ml, setMl] = useState<string>("…");
  const [trendMsg, setTrendMsg] = useState("");

  useEffect(() => { api<Kitchen>("/kitchen").then(setK).catch(() => {}); refreshMl(); }, []);
  async function refreshMl() { try { const s = await api<MLStatus>("/ml/status"); setMl(`engine=${s.engine_in_use} active=${s.active} samples=${s.n_samples} version=${s.version ?? "-"}`); } catch { setMl("unavailable"); } }

  async function save() { if (!k) return; await api("/kitchen", { method: "PATCH", body: { buffer_pct: k.buffer_pct, operating_days: k.operating_days, currency: k.currency } }); setMsg("Saved"); }

  async function importCsv() {
    if (!file) return;
    const fd = new FormData(); fd.append("file", file);
    try { const r = await api<{ imported: number; skipped: number }>("/imports/" + csvKind, { method: "POST", body: fd }); setMsg(`Imported ${r.imported}, skipped ${r.skipped}`); }
    catch (e) { setMsg(e instanceof Error ? e.message : String(e)); }
  }
  async function trainMl() { await api("/ml/train", { method: "POST" }); refreshMl(); }
  async function refreshTrends() { setTrendMsg("Scraping…"); const r = await api<{ items: number; results: unknown[] }>("/trends/refresh", { method: "POST" }); setTrendMsg(`Refreshed ${r.results.length} source(s) for ${r.items} dish(es).`); }

  if (!k) return <p className="text-muted-foreground">Loading…</p>;
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Settings</h1>
      <Card><CardHeader><CardTitle>Kitchen</CardTitle></CardHeader><CardContent className="flex flex-col gap-3">
        <div><Label>Buffer percentage</Label><Input type="number" step="0.01" min={0} max={1} value={k.buffer_pct} onChange={e => setK({ ...k, buffer_pct: +e.target.value })} /></div>
        <div><Label>Operating days (0=Mon … 6=Sun, comma)</Label><Input value={k.operating_days} onChange={e => setK({ ...k, operating_days: e.target.value })} /></div>
        <div><Label>Currency</Label><Input value={k.currency} onChange={e => setK({ ...k, currency: e.target.value })} /></div>
        <Button onClick={save}>Save</Button>{msg && <p className="text-sm text-primary">{msg}</p>}
      </CardContent></Card>

      <Card><CardHeader><CardTitle>CSV import</CardTitle></CardHeader><CardContent className="flex flex-col gap-3">
        <Select value={csvKind} onValueChange={(v) => setCsvKind(v ?? "menu")}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="menu">Menu</SelectItem><SelectItem value="daily-logs">Daily logs</SelectItem><SelectItem value="orders">Orders</SelectItem></SelectContent></Select>
        <Input type="file" accept=".csv" onChange={e => setFile(e.target.files?.[0] || null)} />
        <Button variant="secondary" onClick={importCsv}>Import CSV</Button>
      </CardContent></Card>

      <Card><CardHeader><CardTitle>Machine learning</CardTitle></CardHeader><CardContent className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">{ml}</p><Button variant="secondary" onClick={trainMl}>Retrain ML</Button>
      </CardContent></Card>

      <Card><CardHeader><CardTitle>Trends</CardTitle></CardHeader><CardContent className="flex flex-col gap-3">
        <Button variant="secondary" onClick={refreshTrends}>Scrape trends now</Button><p className="text-sm text-muted-foreground">{trendMsg}</p>
      </CardContent></Card>
    </div>
  );
}
