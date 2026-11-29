import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GridPattern } from "@/components/ui/grid-pattern";
import { cn } from "@/lib/utils";
import { api, session } from "@/lib/api";

export function Login({ onAuthed }: { onAuthed: () => void }) {
  const [kitchen, setKitchen] = useState("");
  const [ident, setIdent] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function go(kind: "login" | "register") {
    setBusy(true); setError("");
    try {
      const isEmail = ident.includes("@");
      const res = kind === "register"
        ? await api<{ access_token: string }>("/auth/register", { method: "POST", body: { kitchen_name: kitchen, password, name: kitchen, ...(isEmail ? { email: ident } : { phone: ident }) } })
        : await api<{ access_token: string }>("/auth/login", { method: "POST", body: { kitchen_name: kitchen, password, ...(isEmail ? { email: ident } : { phone: ident }) } });
      session.token = res.access_token;
      localStorage.setItem("dp_kitchen", kitchen);
      onAuthed();
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  return (
    <div className="relative flex min-h-svh items-center justify-center overflow-hidden p-6">
      <GridPattern width={40} height={40} className={cn("[mask-image:linear-gradient(to_bottom,white,transparent)] opacity-40")} />
      <Card className="relative z-10 w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl">DapurPresisi</CardTitle>
          <CardDescription>Kitchen production planning · shadcn/ui + Magic UI</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-2"><Label htmlFor="kitchen">Kitchen name</Label><Input id="kitchen" value={kitchen} onChange={e => setKitchen(e.target.value)} placeholder="e.g. Warung Ibu" /></div>
          <div className="flex flex-col gap-2"><Label htmlFor="ident">Email or phone</Label><Input id="ident" value={ident} onChange={e => setIdent(e.target.value)} placeholder="you@example.com or 0812..." /></div>
          <div className="flex flex-col gap-2"><Label htmlFor="pass">Password</Label><Input id="pass" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••" /></div>
          {error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
          <Button className="w-full" size="lg" disabled={busy} onClick={() => go("login")}>Login</Button>
          <Button variant="secondary" className="w-full" disabled={busy} onClick={() => go("register")}>Register new kitchen</Button>
        </CardContent>
      </Card>
    </div>
  );
}
