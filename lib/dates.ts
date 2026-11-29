/** Today's date (YYYY-MM-DD) in a given IANA timezone. */
export function todayIn(tz: string) {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

/** "2026-11" → shift by n months */
export function addMonths(ym: string, n: number) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

export function monthLabel(ym: string, style: "short" | "long" = "short") {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-US", { month: style, year: style === "long" ? "numeric" : undefined, timeZone: "UTC" });
}

/** Stored dates are UTC-midnight timestamps of a calendar day; display that calendar day. */
export function dayLabel(ts: string, withYear = false) {
  return new Date(ts.slice(0, 10) + "T00:00:00Z").toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: withYear ? "numeric" : undefined, timeZone: "UTC",
  });
}

export function slugify(name: string) {
  const base = name.toLowerCase().trim().replace(/['"]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  return `${base || "company"}-${Math.random().toString(36).slice(2, 6)}`;
}
