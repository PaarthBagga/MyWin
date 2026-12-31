// All timezone and day math lives here (design decision 8).

// Single user, single timezone for now.
export const TIME_ZONE = "America/Toronto";

// Today's date in TIME_ZONE as "YYYY-MM-DD".
// The "en-CA" locale happens to format dates as YYYY-MM-DD, which is
// exactly the format Postgres expects for a `date` column.
export function todayLocal(now: Date = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: TIME_ZONE });
}

// Add (or subtract) whole days from a "YYYY-MM-DD" string.
// Working at noon UTC means daylight saving never pushes us into the wrong day.
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// Monday of the week that `date` is in. Weeks start on Monday.
export function startOfWeek(date: string): string {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay(); // 0 = Sunday
  const back = day === 0 ? 6 : day - 1;
  return addDays(date, -back);
}

// First day of the month that `date` is in.
export function startOfMonth(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

export type Period = "yesterday" | "week" | "month";

// The date range [from, to] (both inclusive) for a recap period.
export function periodRange(period: Period, today = todayLocal()) {
  if (period === "yesterday") {
    const y = addDays(today, -1);
    return { from: y, to: y };
  }
  if (period === "week") return { from: startOfWeek(today), to: today };
  return { from: startOfMonth(today), to: today };
}

// Feed heading for a day: "Today", "Yesterday", or "Mon, Nov 2".
export function dayLabel(date: string, today = todayLocal()): string {
  if (date === today) return "Today";
  if (date === addDays(today, -1)) return "Yesterday";
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}
