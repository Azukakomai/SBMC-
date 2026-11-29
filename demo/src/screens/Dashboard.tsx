import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api, daysAgo, fmt, todayStr, type ResultsSummary } from "@/lib/api";

export function Dashboard({ nav }: { nav: (s: string) => void }) {
  const [sum, setSum] = useState<ResultsSummary | null>(null);
  useEffect(() => { api<ResultsSummary>(`/results/summary?date_from=${daysAgo(6)}&date_to=${todayStr()}`).then(setSum).catch(() => {}); }, []);
  const cur = sum?.currency || "Rp";

  return (
    <div className="flex flex-col gap-6">
      {/* Purity "Analytics Cards" row */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Leftover %" value={((sum?.leftover_pct || 0) * 100).toFixed(1) + "%"} icon="📉" />
        <StatCard title="Cost avoided" value={fmt(sum?.estimated_cost_avoided || 0, cur)} icon="💰" />
        <StatCard title="Stockouts" value={String(sum?.stockouts || 0)} icon="🛎️" />
        <StatCard title="Complete logs" value={((sum?.completeness_pct || 0) * 100).toFixed(0) + "%"} icon="✅" />
      </div>

      {/* Today's status (SRS) */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <StatCard title="Plan for tomorrow" value="pending" icon="🗓️" />
        <StatCard title="Today's log" value="pending" icon="📋" />
        <StatCard title="Today" value={todayStr()} icon="📅" />
      </div>

      {/* Purity big-button actions */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Button size="lg" className="h-20 rounded-xl text-lg" onClick={() => nav("plan")}>Tomorrow's Plan</Button>
        <Button size="lg" variant="secondary" className="h-20 rounded-xl text-lg" onClick={() => nav("log")}>Log Today</Button>
      </div>

      {/* Purity-style "Active users" insight card */}
      <Card>
        <CardHeader><CardTitle className="text-base">This week</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
          <Mini label="Total produced" value={String(sum?.total_produced || 0)} />
          <Mini label="Total sold" value={String(sum?.total_sold || 0)} />
          <Mini label="Total leftover" value={String(sum?.total_leftover || 0)} />
        </CardContent>
      </Card>
    </div>
  );
}

function StatCard({ title, value, icon }: { title: string; value: string; icon: string }) {
  return (
    <Card className="rounded-[15px] shadow-[0_3.5px_5.5px_0_rgba(0,0,0,0.02)]">
      <CardContent className="flex items-center justify-between pt-6">
        <div>
          <div className="text-xs font-bold text-muted-foreground">{title}</div>
          <div className="mt-1 text-2xl font-bold text-foreground">{value}</div>
        </div>
        <div className="grid size-11 place-items-center rounded-xl bg-[#4FD1C5] text-lg shadow-[0_3.5px_5.5px_0_rgba(0,0,0,0.02)]">{icon}</div>
      </CardContent>
    </Card>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl border border-border p-3"><div className="text-xs text-muted-foreground">{label}</div><div className="text-lg font-bold">{value}</div></div>;
}
