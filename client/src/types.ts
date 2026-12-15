export type Cycle = "weekly" | "monthly" | "quarterly" | "annual";
export type Status = "active" | "paused" | "canceled";
export interface Payment {
  id: string; paidAmountCents: number; paidOn: string; note?: string | null;
  renewalDate?: string | null; status?: "paid" | "failed";
  receipt?: {
    id: string; fileName: string; mimeType: string; uploadedAt: string;
    extractedJson?: {
      merchant: string | null;
      amountCents: number | null;
      currency: string | null;
      paidOn: string | null;
      confidence: number;
    } | null;
    extractedAt?: string | null;
  } | null;
  subscription?: { id: string; name: string; currency: string };
}
export interface Subscription {
  id: string; name: string; category: string; amountCents: number; currency: string;
  billingCycle: Cycle; isTrial: boolean; trialEndsAt?: string | null; nextRenewalDate: string;
  remindDaysBefore: number; status: Status; paymentStatus?: "paid" | "failed" | "projected" | "overdue" | null;
  notes?: string | null; cancellationUrl?: string | null;
  priceIncrease?: { previousMonthlyCents: number; currentMonthlyCents: number; increasePercent: number; currency: string } | null;
  paymentLogs?: Payment[];
  priceHistory?: Array<{ id: string; amountCents: number; currency: string; billingCycle: Cycle; recordedAt: string }>;
}
export interface User {
  id: string; email: string; defaultCurrency: string; leadDaysDefault: number;
  emailVerifiedAt?: string | null; timeZone?: string; theme?: "light" | "dark";
  emailNotifications?: boolean; renewalNotifications?: boolean; trialNotifications?: boolean;
  overdueNotifications?: boolean; inAppNotifications?: boolean;
}
export interface Notification {
  id: string; type: string; title: string; message: string; readAt: string | null; createdAt: string;
  subscription?: { id: string; name: string; currency: string } | null;
}
export interface UserTemplate {
  id: string; name: string; category: string; amountCents: number; currency: string;
  billingCycle: Cycle; isTrial: boolean; remindDaysBefore: number;
}
