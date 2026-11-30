import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { fmt } from "@/lib/api";
import { UNITS, UNIT_LABEL, type Unit } from "@/lib/ingredients";
import { fieldClass, selectClass } from "@/lib/ui";

interface Line {
  key: number;
  name: string;
  amount: number | "";
  unit: Unit;
}

const SAMPLE = {
  vendor: "Pasar Minggu Supplier",
  date: "2026-11-29",
  total: 1245000,
  lines: [
    { name: "Chicken breast", amount: 5, unit: "kg" },
    { name: "Medium rice", amount: 10, unit: "kg" },
    { name: "Chicken eggs", amount: 30, unit: "pcs" },
    { name: "Cooking oil", amount: 2, unit: "l" },
    { name: "Salt", amount: 250, unit: "g" },
  ] as { name: string; amount: number; unit: Unit }[],
};

export function OcrReceipt() {
  const [preview, setPreview] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [lines, setLines] = useState<Line[] | null>(null);
  const [done, setDone] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  function pick(file: File | null) {
    setPreview(file ? URL.createObjectURL(file) : null);
    setFileName(file ? file.name : null);
    setLines(null);
    setDone(false);
  }

  const update = (key: number, patch: Partial<Line>) => setLines((ls) => (ls ? ls.map((l) => (l.key === key ? { ...l, ...patch } : l)) : ls));

  return (
    <div className="flex flex-col gap-8">
      <header>
        <h1 className="text-2xl font-bold">Scan receipt</h1>
        <p className="mt-1 max-w-prose text-sm text-muted-foreground">
          Photograph a supplier receipt, check what was read, and add it to stock. Reading receipts and keeping stock are not connected yet,
          so this screen shows the flow with a sample reading.
        </p>
      </header>

      <div className="grid gap-10 lg:grid-cols-2">
        <section aria-label="Receipt photo" className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold">1. Receipt photo</h2>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            aria-label="Receipt photo"
            onChange={(e) => pick(e.target.files?.[0] ?? null)}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="outline" size="lg" onClick={() => fileRef.current?.click()}>
              {preview ? "Choose another photo" : "Take or choose a photo"}
            </Button>
            <span className="min-w-0 truncate text-sm text-muted-foreground">{fileName ?? "No photo yet"}</span>
          </div>
          {preview ? (
            <img src={preview} alt="The receipt you selected" className="max-h-96 w-full rounded-lg bg-card object-contain" />
          ) : (
            <div className="grid h-48 place-items-center rounded-lg bg-muted/60 px-6 text-center text-sm text-muted-foreground">
              Your receipt photo appears here, next to the reading, so you can compare them.
            </div>
          )}
          <div>
            <Button
              type="button"
              size="lg"
              onClick={() => {
                setLines(SAMPLE.lines.map((l, i) => ({ key: i + 1, ...l })));
                setDone(false);
              }}
            >
              Show a sample reading
            </Button>
          </div>
        </section>

        <section aria-label="Check the reading" className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold">2. Check what was read</h2>
          {!lines ? (
            <p className="max-w-prose text-sm text-muted-foreground">The ingredients read from the receipt appear here. You can fix any line before saving.</p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                Sample: {SAMPLE.vendor}, {SAMPLE.date}, total {fmt(SAMPLE.total)}.
              </p>
              <ul className="divide-y divide-border border-y border-border">
                {lines.map((l) => (
                  <li key={l.key} className="grid grid-cols-[minmax(0,1fr)_5rem_6.5rem_auto] items-center gap-2 py-3">
                    <input aria-label="Ingredient" className={fieldClass} value={l.name} onChange={(e) => update(l.key, { name: e.target.value })} />
                    <input
                      aria-label="Amount"
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="any"
                      className={`${fieldClass} tabular-nums`}
                      value={l.amount}
                      onChange={(e) => update(l.key, { amount: e.target.value === "" ? "" : Number(e.target.value) })}
                    />
                    <select aria-label="Unit" className={selectClass} value={l.unit} onChange={(e) => update(l.key, { unit: e.target.value as Unit })}>
                      {UNITS.map((u) => (
                        <option key={u} value={u}>{UNIT_LABEL[u]}</option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Remove ${l.name || "line"}`}
                      onClick={() => setLines((ls) => (ls ? ls.filter((x) => x.key !== l.key) : ls))}
                    >
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center gap-4">
                <Button size="lg" disabled={lines.length === 0} onClick={() => setDone(true)}>Add to stock</Button>
                {done && (
                  <p aria-live="polite" className="text-sm text-muted-foreground">
                    Nothing was saved. Stock tracking is not built yet, so this only previews the flow.
                  </p>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}