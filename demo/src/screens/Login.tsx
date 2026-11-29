import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { api, session } from "@/lib/api";
import { fieldClass } from "@/lib/ui";

export function Login({ onAuthed }: { onAuthed: () => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [kitchen, setKitchen] = useState("");
  const [ident, setIdent] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const contact = ident.includes("@") ? { email: ident.trim() } : { phone: ident.trim() };
      const res =
        mode === "register"
          ? await api<{ access_token: string }>("/auth/register", {
              method: "POST",
              body: { kitchen_name: kitchen.trim(), password, name: kitchen.trim(), ...contact },
            })
          : await api<{ access_token: string }>("/auth/login", {
              method: "POST",
              body: { kitchen_name: kitchen.trim(), password, ...contact },
            });
      session.token = res.access_token;
      localStorage.setItem("dp_kitchen", kitchen.trim());
      onAuthed();
    } catch (ex) {
      setError(ex instanceof Error ? ex.message : String(ex));
    } finally {
      setBusy(false);
    }
  }

  const registering = mode === "register";

  return (
    <div className="flex min-h-svh items-center justify-center px-6 py-10">
      <div className="w-full max-w-sm">
        <p className="text-lg font-bold">DapurPresisi</p>
        <h1 className="mt-8 text-2xl font-bold">{registering ? "Create your kitchen" : "Log in to your kitchen"}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {registering ? "Start with your kitchen's name and a password." : "Use the kitchen name you registered with."}
        </p>

        <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
          <div>
            <label htmlFor="kitchen" className="text-sm text-muted-foreground">Kitchen name</label>
            <input id="kitchen" className={`${fieldClass} mt-1`} value={kitchen} onChange={(e) => setKitchen(e.target.value)} placeholder="e.g. Warung Ibu" autoComplete="organization" required />
          </div>
          <div>
            <label htmlFor="ident" className="text-sm text-muted-foreground">Email or phone</label>
            <input id="ident" className={`${fieldClass} mt-1`} value={ident} onChange={(e) => setIdent(e.target.value)} autoComplete="username" required />
          </div>
          <div>
            <label htmlFor="pass" className="text-sm text-muted-foreground">Password</label>
            <input
              id="pass"
              type="password"
              className={`${fieldClass} mt-1`}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={registering ? "new-password" : "current-password"}
              minLength={registering ? 6 : undefined}
              required
            />
            {registering && <p className="mt-1 text-sm text-muted-foreground">At least 6 characters.</p>}
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" size="lg" disabled={busy}>
            {busy ? "Please wait…" : registering ? "Create kitchen" : "Log in"}
          </Button>
        </form>

        <p className="mt-6 text-sm text-muted-foreground">
          {registering ? "Already have a kitchen? " : "New here? "}
          <button
            type="button"
            className="underline underline-offset-4"
            onClick={() => {
              setMode(registering ? "login" : "register");
              setError("");
            }}
          >
            {registering ? "Log in" : "Create a kitchen"}
          </button>
        </p>
      </div>
    </div>
  );
}