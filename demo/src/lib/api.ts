import {
  api as demoApi,
  downloadWithAuth as demoDownload,
  session as demoSession,
} from "./api.demo";

// Types and helpers (fmt, todayStr, DayStatus, clearDemoData, ...) stay in api.demo.ts.
export * from "./api.demo";

// Only VITE_DEMO=false switches to the real FastAPI server. Anything else keeps the local demo store.
const USE_REAL = import.meta.env.VITE_DEMO === "false";

export const API_BASE: string = USE_REAL
  ? ((import.meta.env.VITE_API_BASE as string | undefined) ?? "http://localhost:8000")
  : "";

const TOKEN_KEY = "dapur_token";

interface Session {
  token: string;
  clear(): void;
}

const realSession: Session = {
  get token() {
    return localStorage.getItem(TOKEN_KEY) ?? "";
  },
  set token(value: string) {
    localStorage.setItem(TOKEN_KEY, value);
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY);
  },
};

export const session: Session = USE_REAL ? realSession : demoSession;

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.status = status;
  }
}

type Opts = Omit<RequestInit, "body"> & { body?: unknown };

function readDetail(payload: unknown, fallback: string): string {
  const detail = (payload as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail.map((d) => (d as { msg?: string }).msg ?? "Invalid input").join("; ");
  }
  return fallback;
}

export async function api<T = unknown>(path: string, opts: Opts = {}): Promise<T> {
  if (!USE_REAL) return demoApi<T>(path, opts);

  const { body, headers, ...rest } = opts;
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  const res = await fetch(API_BASE + path, {
    ...rest,
    headers: {
      ...(body !== undefined && !isForm ? { "Content-Type": "application/json" } : {}),
      ...(session.token ? { Authorization: `Bearer ${session.token}` } : {}),
      ...((headers as Record<string, string> | undefined) ?? {}),
    },
    body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
  });

  if (!res.ok) {
    let payload: unknown = null;
    try {
      payload = await res.json();
    } catch {
      /* non-JSON error body */
    }
    const isAuthCall = path.startsWith("/auth/login") || path.startsWith("/auth/register");
    if (res.status === 401 && !isAuthCall) {
      session.clear();
      window.location.reload();
    }
    throw new ApiError(readDetail(payload, res.statusText), res.status);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export async function downloadWithAuth(path: string, filename: string): Promise<void> {
  if (!USE_REAL) return demoDownload(path, filename);

  const res = await fetch(API_BASE + path, {
    headers: session.token ? { Authorization: `Bearer ${session.token}` } : {},
  });
  if (!res.ok) throw new ApiError("Download failed", res.status);
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}