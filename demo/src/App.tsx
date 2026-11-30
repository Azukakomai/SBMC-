import { useEffect, useState } from "react";
import {
  CalendarCheck, CircleHelp, ClipboardList, LayoutDashboard, Pin, PinOff, ScanLine,
  Settings as SettingsIcon, ShoppingBag, TrendingDown, UtensilsCrossed, type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tour, TOUR_STEPS } from "@/components/tour";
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

const NAV: { id: string; label: string; icon: LucideIcon }[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "plan", label: "Tomorrow's Plan", icon: CalendarCheck },
  { id: "log", label: "Log Today", icon: ClipboardList },
  { id: "menu", label: "Menu", icon: UtensilsCrossed },
  { id: "orders", label: "Orders", icon: ShoppingBag },
  { id: "results", label: "Results", icon: TrendingDown },
  { id: "ocr", label: "Scan Receipt", icon: ScanLine },
  { id: "settings", label: "Settings", icon: SettingsIcon },
];

const PHONE_PRIMARY = ["dashboard", "plan", "log", "menu"];
const PHONE_LABEL: Record<string, string> = { dashboard: "Dashboard", plan: "Plan", log: "Log", menu: "Menu" };
const TOUR_KEY = "dp_tour_done";
const PIN_KEY = "dp_nav_pinned";

export function App() {
  const [authed, setAuthed] = useState(!!session.token);
  const [screen, setScreen] = useState("dashboard");
  const [moreOpen, setMoreOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [pinned, setPinned] = useState(() => localStorage.getItem(PIN_KEY) === "1");

  useEffect(() => {
    localStorage.setItem(PIN_KEY, pinned ? "1" : "0");
  }, [pinned]);

  useEffect(() => {
    if (!authed || localStorage.getItem(TOUR_KEY)) return;
    const t = window.setTimeout(() => setTourOpen(true), 700);
    return () => window.clearTimeout(t);
  }, [authed]);

  if (!authed) return <Login onAuthed={() => setAuthed(true)} />;

  const kitchen = localStorage.getItem("dp_kitchen") ?? "";
  const railOpen = pinned || tourOpen;
  const label = railOpen
    ? "opacity-100"
    : "opacity-0 group-hover/nav:opacity-100 group-focus-within/nav:opacity-100";

  function go(id: string) {
    setScreen(id);
    setMoreOpen(false);
    window.scrollTo({ top: 0 });
  }

  function logout() {
    session.clear();
    setAuthed(false);
    setScreen("dashboard");
    setMoreOpen(false);
  }

  function startTour() {
    setScreen("dashboard");
    setMoreOpen(false);
    window.scrollTo({ top: 0 });
    window.setTimeout(() => setTourOpen(true), 150);
  }

  function closeTour() {
    localStorage.setItem(TOUR_KEY, "1");
    setTourOpen(false);
  }

  const view =
    screen === "plan" ? <Plan /> :
    screen === "log" ? <LogToday /> :
    screen === "menu" ? <Menu /> :
    screen === "orders" ? <Orders nav={go} /> :
    screen === "results" ? <Results /> :
    screen === "ocr" ? <OcrReceipt /> :
    screen === "settings" ? <Settings /> :
    <Dashboard nav={go} />;

  const moreActive = !PHONE_PRIMARY.includes(screen);
  const rowBase = "flex h-11 w-full items-center gap-3 rounded-lg px-3.5 text-left text-sm transition-colors";

  return (
    <div className="min-h-svh bg-background text-foreground md:flex">
      {/* The wrapper reserves space so the rail can open over the content without shifting it. */}
      <div
        className={
          "relative hidden shrink-0 transition-[width] duration-200 ease-out motion-reduce:transition-none md:block " +
          (pinned ? "w-60" : "w-16")
        }
      >
        <aside
          aria-label="Sidebar"
          className={
            "group/nav fixed top-0 left-0 z-40 flex h-svh flex-col overflow-hidden bg-card px-2 py-4 transition-[width,box-shadow] duration-200 ease-out motion-reduce:transition-none " +
            (railOpen
              ? "w-60"
              : "w-16 hover:w-60 hover:shadow-lg hover:delay-100 focus-within:w-60 focus-within:shadow-lg")
          }
        >
          <div className="flex h-11 items-center px-3.5 text-lg font-bold whitespace-nowrap">
            <span>D</span>
            <span className={`transition-opacity duration-200 ${label}`}>apurPresisi</span>
          </div>

          <nav aria-label="Main" className="mt-4 flex flex-1 flex-col gap-1">
            {NAV.map((n) => {
              const Icon = n.icon;
              const active = screen === n.id;
              return (
                <button
                  key={n.id}
                  type="button"
                  data-tour={`nav-${n.id}`}
                  onClick={() => go(n.id)}
                  aria-current={active ? "page" : undefined}
                  className={
                    `${rowBase} ` +
                    (active ? "bg-muted font-semibold text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground")
                  }
                >
                  <Icon className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span className={`overflow-hidden whitespace-nowrap transition-opacity duration-200 ${label}`}>{n.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex flex-col gap-1">
            <button type="button" onClick={startTour} className={`${rowBase} text-muted-foreground hover:bg-muted/60 hover:text-foreground`}>
              <CircleHelp className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span className={`whitespace-nowrap transition-opacity duration-200 ${label}`}>Take the tour</span>
            </button>
            <button
              type="button"
              onClick={() => setPinned((p) => !p)}
              aria-pressed={pinned}
              className={`${rowBase} text-muted-foreground hover:bg-muted/60 hover:text-foreground`}
            >
              {pinned ? (
                <PinOff className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Pin className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span className={`whitespace-nowrap transition-opacity duration-200 ${label}`}>{pinned ? "Auto-hide menu" : "Keep menu open"}</span>
            </button>
            <p className={`truncate px-3.5 pt-2 text-xs text-muted-foreground transition-opacity duration-200 ${label}`}>{kitchen}</p>
          </div>
        </aside>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 px-4 py-4 md:justify-end md:px-8">
          <span className="font-bold md:hidden">DapurPresisi</span>
          <div className="flex items-center gap-3">
            {kitchen && <span className="hidden text-sm text-muted-foreground md:inline">{kitchen}</span>}
            <Button type="button" variant="outline" size="sm" onClick={logout}>Log out</Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 md:px-8 md:pb-10">{view}</main>
      </div>

      {moreOpen && (
        <div
          id="more-menu"
          className="fixed inset-x-0 bottom-14 z-20 mx-2 mb-[env(safe-area-inset-bottom)] rounded-xl bg-card p-2 shadow-lg md:hidden"
        >
          {NAV.filter((n) => !PHONE_PRIMARY.includes(n.id)).map((n) => (
            <button
              key={n.id}
              type="button"
              data-tour={`nav-${n.id}`}
              onClick={() => go(n.id)}
              aria-current={screen === n.id ? "page" : undefined}
              className={
                "flex h-12 w-full items-center rounded-lg px-3 text-left text-sm " +
                (screen === n.id ? "bg-muted font-semibold" : "hover:bg-muted/60")
              }
            >
              {n.label}
            </button>
          ))}
          <button type="button" className="flex h-12 w-full items-center px-3 text-left text-sm underline underline-offset-4" onClick={startTour}>
            Take the tour
          </button>
        </div>
      )}

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {PHONE_PRIMARY.map((id) => (
          <button
            key={id}
            type="button"
            data-tour={`nav-${id}`}
            onClick={() => go(id)}
            aria-current={screen === id ? "page" : undefined}
            className={"h-14 text-xs " + (screen === id ? "bg-muted font-semibold text-foreground" : "text-muted-foreground")}
          >
            {PHONE_LABEL[id]}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setMoreOpen((o) => !o)}
          aria-expanded={moreOpen}
          aria-controls="more-menu"
          className={"h-14 text-xs " + (moreActive || moreOpen ? "bg-muted font-semibold text-foreground" : "text-muted-foreground")}
        >
          More
        </button>
      </nav>

      {tourOpen && <Tour steps={TOUR_STEPS} onClose={closeTour} />}
    </div>
  );
}

export default App;