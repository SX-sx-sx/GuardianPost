/** Date helpers for the household calendar UI */

export function parseIsoDate(s: string): Date | null {
  const d = new Date(`${s}T12:00:00`);
  return isNaN(d.getTime()) ? null : d;
}

export function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

export function addMonths(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth() + n, 1);
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

export function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function monthLabel(d: Date): string {
  return d.toLocaleString(undefined, { month: "long", year: "numeric" });
}

export function weekdayHeaders(): string[] {
  const base = new Date(2024, 0, 7);
  return Array.from({ length: 7 }, (_, i) =>
    addDays(base, i).toLocaleString(undefined, { weekday: "short" })
  );
}

export function monthGrid(cursor: Date): { date: Date; inMonth: boolean }[] {
  const first = startOfMonth(cursor);
  const start = addDays(first, -first.getDay());
  return Array.from({ length: 42 }, (_, i) => {
    const date = addDays(start, i);
    return { date, inMonth: date.getMonth() === cursor.getMonth() };
  });
}

export function weekDays(cursor: Date): Date[] {
  const start = addDays(cursor, -cursor.getDay());
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function formatTime12(t: string | null | undefined): string {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  if (isNaN(h)) return t;
  const am = h < 12;
  const hr = h % 12 || 12;
  return `${hr}:${String(m || 0).padStart(2, "0")} ${am ? "AM" : "PM"}`;
}

export function todayIso(): string {
  return toIsoDate(new Date());
}
