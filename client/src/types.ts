export type Cycle = "weekly" | "monthly" | "quarterly" | "annual";
export type Status = "active" | "paused" | "canceled";
export interface Payment { id: string; paidAmountCents: number; paidOn: string; note?: string | null; }
export interface Subscription {
  id: string; name: string; category: string; amountCents: number; currency: string;
  billingCycle: Cycle; isTrial: boolean; trialEndsAt?: string | null; nextRenewalDate: string;
  remindDaysBefore: number; status: Status; paymentLogs?: Payment[];
}
export interface User { id: string; email: string; defaultCurrency: string; leadDaysDefault: number; }
