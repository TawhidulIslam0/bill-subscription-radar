import type { Notification, Subscription, User, UserTemplate } from "./types";

const base = import.meta.env.VITE_API_URL ?? "";
export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "ApiError";
  }
}

export interface ImportPreview {
  headers: string[];
  rows: Array<{ line: number; valid: boolean; duplicate: boolean; errors: string[]; record?: { name: string } }>;
  validCount: number;
  invalidCount: number;
  duplicateCount: number;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${base}/api${path}`, {
    ...init, credentials: "include",
    headers: { "Content-Type": "application/json", ...(init.headers ?? {}) }
  });
  const contentType = response.headers.get("content-type") ?? "";
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    const message = data && typeof data === "object" && "error" in data && typeof data.error === "string"
      ? data.error
      : "Request failed.";
    throw new ApiError(message, response.status);
  }
  if (!contentType.includes("application/json") || data === null || typeof data !== "object") {
    throw new Error("The server returned an invalid response. Check that the API is running and connected.");
  }
  return data as T;
}

async function downloadCsv(path: string, filename: string): Promise<void> {
  const response = await fetch(`${base}/api${path}`, { credentials: "include" });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const message = data && typeof data === "object" && "error" in data && typeof data.error === "string"
      ? data.error
      : "Could not download CSV.";
    throw new Error(message);
  }
  const url = URL.createObjectURL(await response.blob());
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

async function downloadFile(path: string, filename: string): Promise<void> {
  const response = await fetch(`${base}/api${path}`, { credentials: "include" });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const message = data && typeof data === "object" && "error" in data && typeof data.error === "string"
      ? data.error
      : "Could not download file.";
    throw new Error(message);
  }
  const url = URL.createObjectURL(await response.blob());
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export const api = {
  me: () => request<{ user: User }>("/auth/me"),
  login: (email: string, password: string) => request<{ user: User }>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  register: (payload: { email: string; password: string; defaultCurrency: string; leadDaysDefault: number }) =>
    request<{ user: User }>("/auth/register", { method: "POST", body: JSON.stringify(payload) }),
  forgotPassword: (email: string) => request<{ ok: boolean; message: string }>("/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) }),
  resetPassword: (token: string, password: string) => request<{ ok: boolean; message: string }>("/auth/reset-password", { method: "POST", body: JSON.stringify({ token, password }) }),
  verifyEmail: (token: string) => request<{ ok: boolean }>("/auth/verify-email", { method: "POST", body: JSON.stringify({ token }) }),
  resendVerification: () => request<{ ok: boolean; message: string }>("/auth/verification/resend", { method: "POST" }),
  updateProfile: (payload: { email?: string; password?: string; currentPassword?: string; defaultCurrency?: string; leadDaysDefault?: number; timeZone?: string; theme?: "light" | "dark"; emailNotifications?: boolean; renewalNotifications?: boolean; trialNotifications?: boolean; overdueNotifications?: boolean; inAppNotifications?: boolean }) =>
    request<{ user: User }>("/auth/me", { method: "PATCH", body: JSON.stringify(payload) }),
  deleteAccount: (password: string) => request<{ ok: boolean }>("/auth/me", { method: "DELETE", body: JSON.stringify({ password }) }),
  logout: () => request<{ ok: boolean }>("/auth/logout", { method: "POST" }),
  list: async () => {
    const data = await request<{ subscriptions: Subscription[] }>("/subscriptions");
    if (!Array.isArray(data.subscriptions)) throw new Error("The server returned an invalid subscriptions list.");
    return data;
  },
  create: (payload: any) => request<{ subscription: Subscription }>("/subscriptions", { method: "POST", body: JSON.stringify(payload) }),
  update: (id: string, payload: any) => request<{ subscription: Subscription }>(`/subscriptions/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  remove: (id: string) => request<{ ok: boolean }>(`/subscriptions/${id}`, { method: "DELETE" }),
  renew: (id: string) => request(`/subscriptions/${id}/renew`, { method: "POST", body: JSON.stringify({}) }),
  payments: () => request<{ payments: import("./types").Payment[] }>("/subscriptions/payments"),
  updatePayment: (id: string, payload: { paidAmountCents?: number; paidOn?: string; note?: string | null; status?: "paid" | "failed" }) =>
    request<{ payment: import("./types").Payment }>(`/subscriptions/payments/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  removePayment: (id: string) => request<{ ok: boolean }>(`/subscriptions/payments/${id}`, { method: "DELETE" }),
  uploadReceipt: async (paymentId: string, file: File) => {
    if (file.size > 2 * 1024 * 1024) throw new Error("Receipt must be smaller than 2 MB.");
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Could not read receipt."));
      reader.onerror = () => reject(new Error("Could not read receipt."));
      reader.readAsDataURL(file);
    });
    const dataBase64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
    return request<{ receipt: NonNullable<import("./types").Payment["receipt"]> }>(
      `/subscriptions/payments/${paymentId}/receipt`,
      { method: "POST", body: JSON.stringify({ fileName: file.name, mimeType: file.type, dataBase64 }) }
    );
  },
  downloadReceipt: (paymentId: string, fileName: string) => downloadFile(`/subscriptions/payments/${paymentId}/receipt`, fileName),
  removeReceipt: (paymentId: string) => request<{ ok: boolean }>(`/subscriptions/payments/${paymentId}/receipt`, { method: "DELETE" }),
  bulkSubscriptions: (ids: string[], action: "pause" | "resume" | "cancel" | "delete") =>
    request<{ updatedCount: number }>("/subscriptions/bulk", { method: "POST", body: JSON.stringify({ ids, action }) }),
  summary: () => request<any>("/dashboard/summary"),
  exportAccount: () => downloadFile("/export", `radar-account-export-${new Date().toISOString().slice(0, 10)}.json`),
  notifications: () => request<{ notifications: Notification[]; unreadCount: number }>("/notifications"),
  markNotificationRead: (id: string) => request<{ ok: boolean }>(`/notifications/${id}/read`, { method: "PATCH" }),
  markAllNotificationsRead: () => request<{ updatedCount: number }>("/notifications/read-all", { method: "PATCH" }),
  categories: () => request<{ categories: Array<{ id: string; name: string }> }>("/categories"),
  createCategory: (name: string) => request<{ category: { id: string; name: string } }>("/categories", { method: "POST", body: JSON.stringify({ name }) }),
  updateCategory: (id: string, name: string) => request<{ category: { id: string; name: string } }>(`/categories/${id}`, { method: "PATCH", body: JSON.stringify({ name }) }),
  deleteCategory: (id: string) => request<{ ok: boolean }>(`/categories/${id}`, { method: "DELETE" }),
  templates: () => request<{ templates: UserTemplate[] }>("/templates"),
  createTemplate: (payload: Omit<UserTemplate, "id">) => request<{ template: UserTemplate }>("/templates", { method: "POST", body: JSON.stringify(payload) }),
  deleteTemplate: (id: string) => request<{ ok: boolean }>(`/templates/${id}`, { method: "DELETE" }),
  previewImport: (csvText: string, columnMap?: Record<string, string>) =>
    request<ImportPreview>("/subscriptions/import/preview", { method: "POST", body: JSON.stringify({ csvText, columnMap }) }),
  importCsv: (csvText: string, columnMap?: Record<string, string>) =>
    request<{ importedCount: number; skippedCount: number; invalidCount: number; duplicateCount: number }>("/subscriptions/import", { method: "POST", body: JSON.stringify({ csvText, columnMap }) }),
  exportSubscriptions: () => downloadCsv("/subscriptions/export.csv", "subscriptions.csv"),
  exportPayments: () => downloadCsv("/subscriptions/payments/export.csv", "payments.csv")
};
