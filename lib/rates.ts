import { all } from "@/lib/db";
import { fromMinor, toMinor } from "@/lib/money";

/** Rate = value of 1 unit of a currency in the workspace's main currency. */
export type Rates = Record<string, number>;

// Used until a rate is saved: the rate the business works with.
const DEFAULTS: Record<string, Rates> = { AED: { USD: 3.5 } };

export async function getRates(companyId: string, base: string): Promise<{ rates: Rates; saved: boolean }> {
  const rates: Rates = { ...(DEFAULTS[base] ?? {}) };
  try {
    const rows = await all<{ currency: string; rate: number }>(`SELECT currency, rate FROM "CurrencyRate" WHERE companyId = ?`, companyId);
    for (const r of rows) if (r.rate > 0 && r.currency !== base) rates[r.currency] = r.rate;
    return { rates, saved: true };
  } catch {
    // The rates table isn't in the database yet: work with the defaults.
    return { rates, saved: false };
  }
}

/** Convert an amount in minor units between currencies through the main currency. Null when a rate is missing. */
export function convert(minor: number, from: string, to: string, base: string, rates: Rates): number | null {
  if (from === to) return minor;
  const toBase = (c: string) => (c === base ? 1 : rates[c]);
  const a = toBase(from), b = toBase(to);
  if (!a || !b) return null;
  return toMinor((fromMinor(minor, from) * a) / b, to);
}

/** Accepts "3.5" and "3,5". */
export function parseRate(raw: FormDataEntryValue | null): number {
  if (typeof raw !== "string") return NaN;
  const s = raw.trim().replace(/\s/g, "");
  const cleaned = /^\d+,\d+$/.test(s) ? s.replace(",", ".") : s;
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return NaN;
  return parseFloat(cleaned);
}
