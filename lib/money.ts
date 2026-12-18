export type Currency = { code: string; name: string; symbol: string; digits: number };

export const CURRENCIES: Currency[] = [
  { code: "AED", name: "UAE Dirham", symbol: "AED", digits: 2 },
  { code: "USD", name: "US Dollar", symbol: "$", digits: 2 },
  { code: "EUR", name: "Euro", symbol: "€", digits: 2 },
  { code: "GBP", name: "British Pound", symbol: "£", digits: 2 },
  { code: "UZS", name: "Uzbek Som", symbol: "UZS", digits: 0 },
  { code: "KZT", name: "Kazakhstani Tenge", symbol: "₸", digits: 2 },
  { code: "RUB", name: "Russian Ruble", symbol: "₽", digits: 2 },
  { code: "TRY", name: "Turkish Lira", symbol: "₺", digits: 2 },
  { code: "INR", name: "Indian Rupee", symbol: "₹", digits: 2 },
  { code: "SAR", name: "Saudi Riyal", symbol: "SAR", digits: 2 },
  { code: "CNY", name: "Chinese Yuan", symbol: "CN¥", digits: 2 },
  { code: "JPY", name: "Japanese Yen", symbol: "¥", digits: 0 },
  { code: "KRW", name: "South Korean Won", symbol: "₩", digits: 0 },
  { code: "CHF", name: "Swiss Franc", symbol: "CHF", digits: 2 },
  { code: "CAD", name: "Canadian Dollar", symbol: "C$", digits: 2 },
  { code: "AUD", name: "Australian Dollar", symbol: "A$", digits: 2 },
  { code: "SGD", name: "Singapore Dollar", symbol: "S$", digits: 2 },
  { code: "HKD", name: "Hong Kong Dollar", symbol: "HK$", digits: 2 },
];

const byCode = new Map(CURRENCIES.map((c) => [c.code, c]));
export const getCurrency = (code: string): Currency => byCode.get(code) ?? { code, name: code, symbol: code, digits: 2 };

export const toMinor = (amount: number, code: string) => Math.round(amount * 10 ** getCurrency(code).digits);
export const fromMinor = (minor: number, code: string) => minor / 10 ** getCurrency(code).digits;

/** "AED 1,234.50", "-$12.00" */
export function formatMoney(minor: number, code: string, opts: { sign?: boolean; compact?: boolean } = {}) {
  const c = getCurrency(code);
  const value = fromMinor(minor, code);
  const num = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: opts.compact ? 0 : c.digits,
    maximumFractionDigits: opts.compact ? 1 : c.digits,
    notation: opts.compact ? "compact" : "standard",
  }).format(Math.abs(value));
  const sign = value < 0 ? "−" : opts.sign && value > 0 ? "+" : "";
  const sym = c.symbol;
  return /^[A-Z]{3}$/.test(sym) ? `${sign}${sym} ${num}` : `${sign}${sym}${num}`;
}

/** Parses "1,234.5" etc. Returns NaN on garbage. */
export function parseAmount(raw: FormDataEntryValue | null): number {
  if (typeof raw !== "string") return NaN;
  const cleaned = raw.replace(/[\s,]/g, "");
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return NaN;
  return parseFloat(cleaned);
}
