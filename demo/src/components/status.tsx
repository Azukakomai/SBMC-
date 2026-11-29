import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type Tone = "pending" | "good" | "bad";

const DOT: Record<Tone, string> = {
  pending: "bg-muted-foreground/60",
  good: "bg-primary",
  bad: "bg-destructive",
};

/** A status is always a word plus a dot, so colour is never the only signal. */
export function Status({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm">
      <span aria-hidden="true" className={cn("size-2 rounded-full", DOT[tone])} />
      {children}
    </span>
  );
}