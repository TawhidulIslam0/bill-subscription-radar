export function dateOnly(input: Date | string): Date {
  if (typeof input === "string") {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input);
    if (!match) throw new Error("Invalid date.");
    const [, year, month, day] = match;
    const value = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
    if (
      value.getUTCFullYear() !== Number(year) ||
      value.getUTCMonth() !== Number(month) - 1 ||
      value.getUTCDate() !== Number(day)
    ) {
      throw new Error("Invalid date.");
    }
    return value;
  }
  const value = input;
  if (Number.isNaN(value.getTime())) throw new Error("Invalid date.");
  return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
}

function addMonths(input: Date, months: number): Date {
  const day = input.getUTCDate();
  const target = new Date(Date.UTC(input.getUTCFullYear(), input.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target;
}

export function addCycle(input: Date, cycle: "weekly" | "monthly" | "quarterly" | "annual"): Date {
  const date = dateOnly(input);
  if (cycle === "weekly") date.setUTCDate(date.getUTCDate() + 7);
  if (cycle === "monthly") return addMonths(date, 1);
  if (cycle === "quarterly") return addMonths(date, 3);
  if (cycle === "annual") return addMonths(date, 12);
  return date;
}

export function daysBetween(a: Date, b: Date): number {
  return Math.round((dateOnly(b).getTime() - dateOnly(a).getTime()) / 86_400_000);
}

export function todayUtc(): Date {
  return dateOnly(new Date());
}

export function dateInTimeZone(input: Date, timeZone: string): Date {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(input);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return dateOnly(`${values.year}-${values.month}-${values.day}`);
}
