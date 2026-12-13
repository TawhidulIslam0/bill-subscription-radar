import type { Subscription, User } from "./types";

const base = import.meta.env.VITE_API_URL ?? "";
async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${base}/api${path}`, {
    ...init, credentials: "include",
    headers: { "Content-Type": "application/json", ...(init.headers ?? {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? "Request failed.");
  return data as T;
}
export const api = {
  me: () => request<{ user: User }>("/auth/me"),
  login: (email: string, password: string) => request<{ user: User }>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  register: (payload: { email: string; password: string; defaultCurrency: string; leadDaysDefault: number }) =>
    request<{ user: User }>("/auth/register", { method: "POST", body: JSON.stringify(payload) }),
  logout: () => request<{ ok: boolean }>("/auth/logout", { method: "POST" }),
  list: () => request<{ subscriptions: Subscription[] }>("/subscriptions"),
  create: (payload: any) => request<{ subscription: Subscription }>("/subscriptions", { method: "POST", body: JSON.stringify(payload) }),
  update: (id: string, payload: any) => request<{ subscription: Subscription }>(`/subscriptions/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  remove: (id: string) => request<{ ok: boolean }>(`/subscriptions/${id}`, { method: "DELETE" }),
  renew: (id: string) => request(`/subscriptions/${id}/renew`, { method: "POST", body: JSON.stringify({}) }),
  summary: () => request<any>("/dashboard/summary")
};
