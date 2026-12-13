export function dateOnly(input: Date | string): Date {
  const value = typeof input === "string" ? new Date(`${input}T00:00:00.000Z`) : input;
  if (Number.isNaN(value.getTime())) throw new Error("Invalid date.");
  return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
}

export function addCycle(input: Date, cycle: "weekly" | "monthly" | "quarterly" | "annual"): Date {
  const date = dateOnly(input);
  if (cycle === "weekly") date.setUTCDate(date.getUTCDate() + 7);
  if (cycle === "monthly") date.setUTCMonth(date.getUTCMonth() + 1);
  if (cycle === "quarterly") date.setUTCMonth(date.getUTCMonth() + 3);
  if (cycle === "annual") date.setUTCFullYear(date.getUTCFullYear() + 1);
  return date;
}

export function daysBetween(a: Date, b: Date): number {
  return Math.round((dateOnly(b).getTime() - dateOnly(a).getTime()) / 86_400_000);
}

export function todayUtc(): Date {
  return dateOnly(new Date());
}
