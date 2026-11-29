/** Pure helpers that turn API lists into the small aggregates dashboards chart. */

/** Counts items by a string key (items with an empty key are ignored). */
export function countBy<T>(items: readonly T[], key: (item: T) => string | null | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const item of items) {
    const k = key(item);
    if (k) out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}

/** Counts ISO timestamps per calendar day for the last `days` days (oldest first, today included). */
export function countByDay(
  dates: readonly (string | null | undefined)[],
  days: number,
  today: Date = new Date(),
): { date: string; name: string; value: number }[] {
  const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const buckets = Array.from({ length: days }, (_, i) => {
    const d = new Date(start);
    d.setUTCDate(start.getUTCDate() - (days - 1 - i));
    const date = d.toISOString().slice(0, 10);
    return { date, name: date.slice(5), value: 0 };
  });
  const index = new Map(buckets.map((b, i) => [b.date, i]));
  for (const iso of dates) {
    const i = iso ? index.get(iso.slice(0, 10)) : undefined;
    if (i !== undefined) buckets[i].value += 1;
  }
  return buckets;
}

/** Whole days elapsed since `iso` (never negative). */
export function ageInDays(iso: string | null | undefined, now: number = Date.now()): number {
  if (!iso) return 0;
  return Math.max(0, Math.floor((now - new Date(iso).getTime()) / 86_400_000));
}

/** Turns a record of counts into chart rows, dropping zero entries. */
export function toChartRows(counts: Record<string, number>, label: (k: string) => string = (k) => k) {
  return Object.entries(counts)
    .filter(([, v]) => v > 0)
    .map(([k, v]) => ({ name: label(k), value: v }));
}
