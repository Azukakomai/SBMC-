import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { api, type Kitchen, type MLStatus } from "@/lib/api";
import { fieldClass, selectClass } from "@/lib/ui";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const IMPORT_HINT: Record<string, string> = {
  menu: "Columns: name, recipe, cost_per_portion, min_batch.",
  "daily-logs": "Columns must match the daily log sample file.",
  orders: "Columns must match the orders sample file.",
};

export function Settings() {
  const [loaded, setLoaded] = useState(false);
  const [buffer, setBuffer] = useState<number | "">("");
  const [days, setDays] = useState<number[]>([]);
  const [currency, setCurrency] = useState("Rp");
  const [base, setBase] = useState("");
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState("menu");
  const [file, setFile] = useState<File | null>(null);
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const [ml, setMl] = useState<MLStatus | null>(null);
  const [mlMsg, setMlMsg] = useState<string | null>(null);
  const [trendMsg, setTrendMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    api<Kitchen>("/kitchen")
      .then((k) => {
        if (!alive) return;
        const b = Math.round(Number(k.buffer_pct) * 100);
        const d = (k.operating_days || "").split(",").filter((x) => x.trim() !== "").map(Number);
        const c = k.currency || "Rp";
        setBuffer(b);
        setDays(d);
        setCurrency(c);
        setBase(JSON.stringify([b, [...d].sort((x, y) => x - y), c]));
        setLoaded(true);
      })
      .catch((e: Error) => {
        if (!alive) return;
        setError(e.message);
        setLoaded(true);
      });
    api<MLStatus>("/ml/status")
      .then((s) => {
        if (alive) setMl(s);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const current = JSON.stringify([buffer, [...days].sort((x, y) => x - y), currency.trim() || "Rp"]);
  const dirty = loaded && base !== "" && current !== base;

  const toggleDay = (d: number) => {
    setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]));
    setSaveMsg(null);
  };

  async function saveKitchen() {
    setError(null);
    setSaveMsg(null);
    const b = Number(buffer);
    if (buffer === "" || b < 0 || b > 100) {
      setError("Safety buffer must be between 0 and 100 percent.");
      return;
    }
    if (days.length === 0) {
      setError("Pick at least one day you cook.");
      return;
    }
    try {
      await api("/kitchen", {
        method: "PATCH",
        body: { buffer_pct: b / 100, operating_days: [...days].sort((x, y) => x - y).join(","), currency: currency.trim() || "Rp" },
      });
      setBase(current);
      setSaveMsg("Saved.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    }
  }

  async function importCsv() {
    if (!file) return;
    setImportMsg(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await api<{ imported: number; skipped: number; errors?: string[] }>("/imports/" + kind, { method: "POST", body: fd });
      setImportMsg(`Imported ${r.imported}, skipped ${r.skipped}.${r.errors?.length ? ` ${r.errors.slice(0, 3).join(" ")}` : ""}`);
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
    } catch (e) {
      setImportMsg(e instanceof Error ? e.message : "Import failed.");
    }
  }

  async function retrain() {
    setMlMsg("Retraining…");
    try {
      await api("/ml/train", { method: "POST" });
      setMl(await api<MLStatus>("/ml/status"));
      setMlMsg("Done.");
    } catch (e) {
      setMlMsg(e instanceof Error ? e.message : "Could not retrain.");
    }
  }

  async function refreshTrends() {
    setTrendMsg("Refreshing…");
    try {
      const r = await api<{ items: number; results: unknown[] }>("/trends/refresh", { method: "POST" });
      setTrendMsg(`Refreshed ${r.results.length} source(s) for ${r.items} dish(es).`);
    } catch (e) {
      setTrendMsg(e instanceof Error ? e.message : "Could not refresh trends.");
    }
  }

  if (!loaded) return <p className="text-muted-foreground">Loading…</p>;

  return (
    <div className="flex flex-col gap-10">
      <header>
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">How your kitchen works, and where your data comes from.</p>
      </header>

      <div className="grid gap-12 lg:grid-cols-2">
        <section aria-label="Kitchen" className="flex max-w-md flex-col gap-6">
          <h2 className="text-lg font-semibold">Kitchen</h2>
          <div>
            <label htmlFor="buffer" className="text-sm font-medium">Safety buffer (%)</label>
            <p className="mt-0.5 text-sm text-muted-foreground">Extra portions added on top of the forecast, so you rarely run out.</p>
            <input
              id="buffer"
              type="number"
              inputMode="decimal"
              min={0}
              max={100}
              step={1}
              className={`${fieldClass} mt-2 max-w-32`}
              value={buffer}
              onChange={(e) => {
                setBuffer(e.target.value === "" ? "" : Number(e.target.value));
                setSaveMsg(null);
              }}
            />
          </div>

          <div>
            <p className="text-sm font-medium">Days you cook</p>
            <div role="group" aria-label="Days you cook" className="mt-2 grid grid-cols-7 gap-2">
              {DAYS.map((label, i) => {
                const on = days.includes(i);
                return (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleDay(i)}
                    className={
                      "h-11 rounded-lg text-sm transition-colors " +
                      (on ? "bg-foreground font-semibold text-background" : "bg-card text-muted-foreground hover:bg-muted")
                    }
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="currency" className="text-sm font-medium">Currency label</label>
            <input
              id="currency"
              className={`${fieldClass} mt-2 max-w-32`}
              value={currency}
              onChange={(e) => {
                setCurrency(e.target.value);
                setSaveMsg(null);
              }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <Button size="lg" onClick={() => void saveKitchen()} disabled={!dirty}>Save settings</Button>
            <p aria-live="polite" className="text-sm text-muted-foreground">{dirty ? "Unsaved changes" : saveMsg}</p>
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </section>

        <section aria-label="Import" className="flex max-w-md flex-col gap-4">
          <h2 className="text-lg font-semibold">Import from CSV</h2>
          <p className="text-sm text-muted-foreground">Bring in history so the first plans have something to learn from. Import the menu first, then past daily logs, then orders.</p>
          <div>
            <label htmlFor="csv-kind" className="text-sm font-medium">What are you importing?</label>
            <select id="csv-kind" className={`${selectClass} mt-2`} value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="menu">Menu</option>
              <option value="daily-logs">Past daily logs</option>
              <option value="orders">Orders</option>
            </select>
            <p className="mt-1 text-sm text-muted-foreground">{IMPORT_HINT[kind]}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={fileRef}
              id="csv-file"
              type="file"
              accept=".csv"
              className="sr-only"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setImportMsg(null);
              }}
            />
            <Button type="button" variant="outline" onClick={() => fileRef.current?.click()}>Choose CSV file</Button>
            <span className="min-w-0 truncate text-sm text-muted-foreground">{file ? file.name : "No file chosen"}</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Button size="lg" disabled={!file} onClick={() => void importCsv()}>Import file</Button>
            <p aria-live="polite" className="text-sm text-muted-foreground">{importMsg}</p>
          </div>
        </section>
      </div>

      <details className="max-w-md">
        <summary className="cursor-pointer text-lg font-semibold">Advanced</summary>
        <div className="mt-4 flex flex-col gap-8">
          <div className="flex flex-col gap-3">
            <h3 className="font-semibold">Forecast method</h3>
            <p className="text-sm text-muted-foreground">
              {ml
                ? `${ml.engine_in_use === "ml" ? "Learned from your history" : "Average of similar days"}, based on ${ml.n_samples} logged dish-days. A learned model is only used when it beats the simple average.`
                : "Status unavailable."}
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <Button variant="outline" onClick={() => void retrain()}>Retrain now</Button>
              <p aria-live="polite" className="text-sm text-muted-foreground">{mlMsg}</p>
            </div>
          </div>
          <div className="flex flex-col gap-3">
            <h3 className="font-semibold">Search trends</h3>
            <p className="text-sm text-muted-foreground">Optional. Pulls public search interest for dishes you track. The app works without it.</p>
            <div className="flex flex-wrap items-center gap-4">
              <Button variant="outline" onClick={() => void refreshTrends()}>Refresh trends</Button>
              <p aria-live="polite" className="text-sm text-muted-foreground">{trendMsg}</p>
            </div>
          </div>
        </div>
      </details>
    </div>
  );
}