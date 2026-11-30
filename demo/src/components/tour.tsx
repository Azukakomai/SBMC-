import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";

export interface TourStep {
  target: string | null;
  title: string;
  body: string;
}

export const TOUR_STEPS: TourStep[] = [
  {
    target: null,
    title: "Welcome to DapurPresisi",
    body: "This app helps your kitchen cook the right amount: plan tomorrow, log today, and see what you save. This one-minute tour shows where things are.",
  },
  {
    target: "today-status",
    title: "Your two daily jobs",
    body: "Approve tomorrow's plan, then log today's service. Each box shows whether it is done and opens the right screen.",
  },
  {
    target: "kpis",
    title: "How the kitchen is doing",
    body: "Leftover rate is the share of cooked portions you did not sell. Saved and wasted turn that into rupiah of ingredients. Sold out shows when you ran short.",
  },
  {
    target: "trend",
    title: "The trend",
    body: "Daily leftover rate, with your baseline as a dashed line. Staying below the line means you waste less than before.",
  },
  {
    target: "nav-menu",
    title: "Menu: set up your dishes",
    body: "Add each dish and list what goes into one portion. That gives you cost per portion and shopping quantities.",
  },
  {
    target: "nav-orders",
    title: "Orders: what is already booked",
    body: "Enter confirmed orders for a day. They count toward that day's plan.",
  },
  {
    target: "nav-plan",
    title: "Tomorrow's plan",
    body: "See how many of each dish to cook, change numbers if you know better, then approve. Your changes are remembered.",
  },
  {
    target: "nav-log",
    title: "Log today",
    body: "At the end of service, enter what you cooked and sold. Left over is worked out for you.",
  },
  {
    target: "nav-results",
    title: "Results",
    body: "Weekly leftover, savings, and which dishes waste the most, with CSV and PDF downloads.",
  },
  {
    target: null,
    title: "Start with your dishes",
    body: "Open Menu and add your first dish. You can replay this tour from the sidebar at any time.",
  },
];

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const CARD_W = 340;

function findTarget(name: string): HTMLElement | null {
  const nodes = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`));
  for (const n of nodes) {
    const r = n.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return n;
  }
  return null;
}

function cardStyle(rect: Rect | null): CSSProperties {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (!rect) {
    return { top: "50%", left: "50%", transform: "translate(-50%, -50%)", width: `min(${CARD_W}px, calc(100vw - 2rem))` };
  }
  if (vw < 768) return { left: 16, right: 16, bottom: 16 };
  const gap = 16;
  if (rect.left + rect.width + gap + CARD_W <= vw - 16) {
    return { left: rect.left + rect.width + gap, top: Math.min(Math.max(16, rect.top), vh - 260), width: CARD_W };
  }
  const left = Math.min(Math.max(16, rect.left), vw - CARD_W - 16);
  if (rect.top + rect.height + gap + 240 <= vh) return { left, top: rect.top + rect.height + gap, width: CARD_W };
  return { left, bottom: vh - rect.top + gap, width: CARD_W };
}

export function Tour({ steps, onClose }: { steps: TourStep[]; onClose: () => void }) {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const step = steps[i];
  const last = i === steps.length - 1;

  const measure = useCallback(() => {
    const el = step.target ? findTarget(step.target) : null;
    if (!el) {
      setRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
  }, [step]);

  useLayoutEffect(() => {
    if (step.target) findTarget(step.target)?.scrollIntoView({ block: "center" });
    measure();
  }, [step, measure]);

  useEffect(() => {
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [measure]);

  useEffect(() => {
    cardRef.current?.querySelector<HTMLButtonElement>("[data-next]")?.focus();
  }, [i]);

  const valid = (j: number) => {
    const t = steps[j].target;
    return t === null || findTarget(t) !== null;
  };
  const go = (dir: 1 | -1) => {
    let j = i + dir;
    while (j >= 0 && j < steps.length && !valid(j)) j += dir;
    if (j < 0) return;
    if (j >= steps.length) {
      onClose();
      return;
    }
    setI(j);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0" aria-hidden="true" />
      {rect ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed rounded-lg"
          style={{
            top: rect.top - 6,
            left: rect.left - 6,
            width: rect.width + 12,
            height: rect.height + 12,
            boxShadow: "0 0 0 9999px rgb(28 33 30 / 0.6)",
            outline: "2px solid #fff",
          }}
        />
      ) : (
        <div aria-hidden="true" className="absolute inset-0" style={{ background: "rgb(28 33 30 / 0.6)" }} />
      )}

      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        className="absolute rounded-xl bg-card p-5 shadow-lg"
        style={cardStyle(rect)}
      >
        <h2 id="tour-title" className="text-lg font-bold">{step.title}</h2>
        <p id="tour-body" className="mt-2 text-sm text-muted-foreground">{step.body}</p>
        <div className="mt-5 flex items-center justify-between gap-3">
          <p className="text-sm tabular-nums text-muted-foreground">{i + 1} of {steps.length}</p>
          <div className="flex items-center gap-2">
            {!last && <Button variant="ghost" onClick={onClose}>Skip</Button>}
            {i > 0 && <Button variant="outline" onClick={() => go(-1)}>Back</Button>}
            <Button data-next="" onClick={() => (last ? onClose() : go(1))}>{last ? "Done" : "Next"}</Button>
          </div>
        </div>
      </div>
    </div>
  );
}