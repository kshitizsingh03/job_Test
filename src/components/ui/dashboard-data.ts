import {apiHeaders} from '../../services/campus.js';
import { getCsrfToken, setCsrfToken } from "../../services/apiClient.js";

export const products = ["LMS", "Job Ready", "CRM", "CMS", "Custom software"] as const;
export type Product = typeof products[number];
export type Batch = { id: string; name: string };
export type Student = {
  id: string;
  name: string;
  email: string;
  batchId: string;
  planId?: string;
  planName?: string;
  planExpiresAt?: string | null;
  paidAmountInr?: number | null;
  discountInr?: number | null;
  paidAt?: string | null;
  signedUp: string;
  enrolled: string | null;
  lastActive: string | null;
  onboarding?: {phone?:string;college?:string;stream?:string};
  atsScore?: number | null;
  careerAim?: string;
  readinessScore?: number | null;
};
export type Day = { date: string; signups: number; active: number; views: number; enrolments: number };
export type Metric = Exclude<keyof Day, "date">;
export interface DashboardData {
  user: { name?: string | null; email: string; picture?: string | null; role?: string };
  creditPaise: number;
  commerce?:any;
  purchases: Product[];
  productLinks?: Partial<Record<Product, string>>;
  today: string;
  batches: Batch[];
  students: Student[];
  history: Record<string, Day[]>;
  reports?: Record<string, [string, string][]>;
  aiEnabled?: boolean;
}
export type AdminSource = {
  load: () => Promise<DashboardData>;
  addBatch: (name: string) => Promise<DashboardData>;
  updateStudentBatch?: (studentId: string, batch: string) => Promise<DashboardData>;
  contact: (product: Product, message: string) => Promise<void>;
  ask?: (question: string) => Promise<string>;
  demo?: boolean;
};

export function displayName(user: DashboardData["user"]) {
  return (
    user.name?.trim() ||
    user.email
      .split("@")[0]
      .split("+")[0]
      .replace(/[._\-\d]+/g, " ")
      .trim()
      .replace(/\b\w/g, (c) => c.toUpperCase()) ||
    "Admin"
  );
}

export function iso(today: string, delta: number) {
  const d = new Date(today + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

export function dateLabel(day: string, long = false) {
  return new Date(day + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: long ? "long" : "short",
    year: long ? "numeric" : undefined,
    timeZone: "UTC",
  });
}

export function series(data: DashboardData, batch: string, range: number) {
  const byDate = new Map<string, Day>();
  for (const group of data.batches) {
    if (batch && batch !== group.id) continue;
    for (const row of data.history[group.id] || []) {
      const total = byDate.get(row.date) || {
        date: row.date,
        active: 0,
        views: 0,
        signups: 0,
        enrolments: 0,
      };
      total.signups += row.signups;
      total.active += row.active;
      total.enrolments += row.enrolments;
      total.views += row.views;
      byDate.set(row.date, total);
    }
  }
  return Array.from({ length: range * 2 }, (_, i) => {
    const date = iso(data.today, i + 1 - range * 2);
    return byDate.get(date) || { date, signups: 0, active: 0, views: 0, enrolments: 0 };
  });
}

export const fmt = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 1 });
export const rupees = (paise: number) =>
  (paise / 100).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: paise % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  });
export const sum = (rows: Day[], key: Metric) => rows.reduce((v, d) => v + d[key], 0);
export const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0);

// Same-origin, cookie + CSRF authenticated integration. The server owns all identity and purchase data.
export function apiSource(base = "/api/admin"): AdminSource {
  async function request(path: string, body?: object, method?: "GET" | "POST" | "PUT") {
    const httpMethod = method || (body ? "POST" : "GET");
    const headers: Record<string, string> = {...apiHeaders};
    if (body) headers["Content-Type"] = "application/json";
    if (httpMethod !== "GET") {
      const csrf = getCsrfToken();
      if (csrf) headers["X-CSRF-Token"] = csrf;
    }
    const res = await fetch(base + path, {
      method: httpMethod,
      credentials: "include",
      cache: "no-store",
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      let msg = "";
      try {
        const errBody = await res.json();
        msg = errBody?.error || "";
      } catch {
        // ignore parse errors
      }
      throw new Error(
        msg ||
          (res.status === 403
            ? "Admin access required."
            : res.status === 409
              ? "This batch already exists."
              : "Unable to complete the request. Please try again.")
      );
    }
    if (res.status === 204) return undefined;
    const json = await res.json();
    if (json?.csrfToken) setCsrfToken(json.csrfToken);
    return json;
  }

  return {
    load: () => request("/dashboard"),
    addBatch: (name) => request("/batches", { name }, "POST"),
    updateStudentBatch: async (studentId, batch) => {
      await request(`/students/${encodeURIComponent(studentId)}/batch`, { batch }, "PUT");
      return request("/dashboard");
    },
    contact: async (product, message) => {
      await request("/contact", { product, message }, "POST");
    },
    ask: async (question) => (await request("/assistant", { question }, "POST")).answer,
  };
}
