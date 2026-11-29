import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { session } from "@/lib/api";
import { Login } from "@/screens/Login";
import { Dashboard } from "@/screens/Dashboard";
import { Menu } from "@/screens/Menu";
import { Orders } from "@/screens/Orders";
import { Plan } from "@/screens/Plan";
import { LogToday } from "@/screens/LogToday";
import { Results } from "@/screens/Results";
import { Settings } from "@/screens/Settings";
import { OcrReceipt } from "@/screens/OcrReceipt";
import { useState } from "react";

const NAV = [
  { id: "dashboard", label: "Home" },
  { id: "plan", label: "Tomorrow's Plan" },
  { id: "log", label: "Log Today" },
  { id: "menu", label: "Menu" },
  { id: "orders", label: "Orders" },
  { id: "results", label: "Results" },
  { id: "ocr", label: "Scan Receipt" },
  { id: "settings", label: "Settings" },
];

const TITLES: Record<string, string> = {
  dashboard: "Dashboard", plan: "Tomorrow's Plan", log: "Log Today", menu: "Menu", orders: "Confirmed Orders", results: "Results", ocr: "Scan Receipt", settings: "Settings",
};

export function App() {
  const [authed, setAuthed] = useState(!!session.token);
  const [screen, setScreen] = useState("dashboard");

  if (!authed) return <Login onAuthed={() => setAuthed(true)} />;
  function logout() { session.clear(); setAuthed(false); setScreen("dashboard"); }

  const view =
    screen === "plan" ? <Plan /> :
    screen === "log" ? <LogToday /> :
    screen === "menu" ? <Menu /> :
    screen === "orders" ? <Orders /> :
    screen === "results" ? <Results /> :
    screen === "ocr" ? <OcrReceipt /> :
    screen === "settings" ? <Settings /> :
    <Dashboard nav={setScreen} />;

  const title = TITLES[screen] || "Dashboard";

  return (
    <div className="flex min-h-svh bg-background text-foreground">
      {/* Purity-style left sidebar */}
      <aside className="sticky top-0 hidden h-svh w-[290px] shrink-0 flex-col border-r border-border bg-card p-5 md:flex">
        <div className="mb-8 flex items-center gap-2 px-2">
          <span className="grid size-9 place-items-center rounded-xl bg-primary text-lg font-bold text-primary-foreground">D</span>
          <span className="text-lg font-bold text-foreground">DapurPresisi</span>
        </div>
        <nav className="flex flex-1 flex-col gap-1">
          {NAV.map(n => (
            <button key={n.id} onClick={() => setScreen(n.id)}
              className={"flex items-center rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-colors " +
                (screen === n.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
              {n.label}
            </button>
          ))}
        </nav>
        <div className="mt-4 rounded-xl bg-muted p-3 text-xs text-muted-foreground">
          Kitchen production planning · shadcn/ui + Magic UI · Purity layout
        </div>
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Purity-style top bar / breadcrumb */}
        <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-border bg-card/80 px-4 py-3 backdrop-blur md:px-8">
          <div>
            <div className="text-xs text-muted-foreground">Pages / <span className="text-foreground">{title}</span></div>
            <div className="text-sm font-bold text-foreground md:text-base">{title}</div>
          </div>
          <div className="flex items-center gap-2 md:gap-3">
            <Input placeholder="Type here..." className="hidden h-9 w-48 bg-muted md:block" />
            <button className="grid size-9 place-items-center rounded-xl border border-border bg-card text-muted-foreground" aria-label="Notifications">🔔</button>
            <button className="grid size-9 place-items-center rounded-xl bg-primary text-xs font-bold text-primary-foreground" aria-label="Account">D</button>
            <Button variant="outline" size="sm" className="hidden md:inline-flex" onClick={logout}>Logout</Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 pb-24 md:p-8 md:pb-8">{view}</main>

        {/* mobile bottom nav (Purity shell stays mobile-first) */}
        <nav className="fixed bottom-0 left-0 right-0 z-10 grid grid-cols-4 gap-1 border-t border-border bg-card p-2 md:hidden">
          {NAV.slice(0, 4).map(n => (
            <button key={n.id} onClick={() => setScreen(n.id)}
              className={"rounded-lg px-1 py-2 text-[11px] font-semibold " + (screen === n.id ? "bg-primary text-primary-foreground" : "bg-muted text-foreground")}>{n.label}</button>
          ))}
        </nav>
      </div>
    </div>
  );
}

export default App;
