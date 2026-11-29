import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

// ============================================================
// OCR receipt scanner — LARP / demo only. No real OCR, no backend.
// Whatever the user uploads, we render a PRELOADED scanned result
// and pretend it was saved to the database. Every ingredient
// includes its measurement.
// ============================================================

interface ScannedIngredient { name: string; amount: number; unit: string; category: string }

const SCANNED_RECEIPT = {
  vendor: "Pasar Minggu Supplier",
  date: "2026-11-29",
  receipt_no: "INV-2026-11-29-044",
  total: 1_245_000,
  currency: "Rp",
  ingredients: [
    { name: "Chicken breast", amount: 5, unit: "kg", category: "protein" },
    { name: "Medium rice", amount: 10, unit: "kg", category: "staple" },
    { name: "Chicken eggs", amount: 30, unit: "pcs", category: "protein" },
    { name: "Cucumber", amount: 2, unit: "kg", category: "vegetable" },
    { name: "Shallots", amount: 1, unit: "kg", category: "vegetable" },
    { name: "Garlic", amount: 500, unit: "g", category: "vegetable" },
    { name: "Cooking oil", amount: 2, unit: "l", category: "condiment" },
    { name: "Salt", amount: 250, unit: "g", category: "condiment" },
    { name: "Chili paste", amount: 300, unit: "g", category: "condiment" },
    { name: "Rice vermicelli", amount: 1, unit: "kg", category: "staple" },
    { name: "Chicken broth", amount: 2, unit: "l", category: "other" },
  ] as ScannedIngredient[],
};

type Phase = "idle" | "scanning" | "scanned" | "saved";

export function OcrReceipt() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [scanned, setScanned] = useState(SCANNED_RECEIPT);

  function onPick(f: File | null) {
    setFile(f);
    setPreview(f ? URL.createObjectURL(f) : null);
    setPhase("idle");
  }

  function scan() {
    // LARP: pretend OCR runs; return preloaded data regardless of what was uploaded.
    setPhase("scanning");
    setTimeout(() => { setScanned(SCANNED_RECEIPT); setPhase("scanned"); }, 900);
  }

  function save() {
    // LARP: pretend it persisted. No backend.
    setPhase("saved");
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Scan Receipt (OCR)</h1>
      <p className="text-sm text-muted-foreground">
        Snap or upload a supplier receipt. OCR reads ingredients + measurements and adds them to inventory.
        <Badge variant="secondary" className="ml-2">demo · not real OCR</Badge>
      </p>

      <Card><CardContent className="flex flex-col gap-3 pt-6">
        <input type="file" accept="image/*" capture="environment"
          onChange={e => onPick(e.target.files?.[0] || null)} />
        {preview && <img src={preview} alt="receipt preview" className="max-h-64 rounded-xl border border-border object-contain" />}
        <p className="text-xs text-muted-foreground">{file ? file.name : "No file chosen — upload anything; demo returns preloaded data."}</p>
        <Button size="lg" className="h-14" onClick={scan} disabled={!file && phase !== "scanned"}>Scan receipt</Button>
      </CardContent></Card>

      {phase === "scanning" && <p className="text-sm text-muted-foreground">OCR reading receipt…</p>}

      {(phase === "scanned" || phase === "saved") && (
        <Card><CardHeader><CardTitle className="text-base">Extracted from receipt</CardTitle></CardHeader><CardContent className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div><span className="text-muted-foreground">Vendor</span><div className="font-semibold">{scanned.vendor}</div></div>
            <div><span className="text-muted-foreground">Date</span><div className="font-semibold">{scanned.date}</div></div>
            <div><span className="text-muted-foreground">Receipt #</span><div className="font-semibold">{scanned.receipt_no}</div></div>
            <div><span className="text-muted-foreground">Total</span><div className="font-semibold">{scanned.currency} {scanned.total.toLocaleString()}</div></div>
          </div>

          <div className="rounded-xl border border-border">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-border text-left text-muted-foreground"><th className="p-2">Ingredient</th><th className="p-2">Measurement</th><th className="p-2">Category</th></tr></thead>
              <tbody>
                {scanned.ingredients.map((ing, i) => (
                  <tr key={i} className="border-b border-border last:border-0">
                    <td className="p-2 font-medium">{ing.name}</td>
                    <td className="p-2"><Badge>{ing.amount} {ing.unit}</Badge></td>
                    <td className="p-2 text-muted-foreground">{ing.category}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Button size="lg" className="h-14" onClick={save}>Save to database</Button>
        </CardContent></Card>
      )}

      {phase === "saved" && (
        <div className="rounded-xl bg-green-50 px-4 py-3 text-sm font-semibold text-green-700">
          Saved ✓ added {scanned.ingredients.length} ingredients (with measurements) to the database. (demo — nothing persisted)
        </div>
      )}
    </div>
  );
}
