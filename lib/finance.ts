import "server-only";
import { all } from "./db";
import { addMonths } from "./dates";

export type AccountRow = {
  id: string; name: string; type: string; currency: string; color: string;
  openingBalance: number; archived: number; balance: number; txCount: number;
};
export type CategoryRow = { id: string; name: string; kind: "income" | "expense"; color: string; txCount: number };
export type TxRow = {
  id: string; type: "income" | "expense"; amountMinor: number; currency: string; date: string;
  payee: string; note: string; accountId: string; accountName: string; accountColor: string;
  categoryId: string | null; categoryName: string | null; categoryColor: string | null;
};

/** Staff ledger entries are mirrored into "Transaction" with this payee prefix and no category. */
export const STAFF_PAYEE_PREFIX = "Staff: ";

/** Balances computed in SQL over ALL transactions (the old app only looked at the latest 500). */
export function getAccounts(companyId: string, includeArchived = true) {
  return all<AccountRow>(
    `SELECT a.id, a.name, a.type, a.currency, a.color, a.openingBalance, a.archived,
       a.openingBalance + COALESCE(SUM(CASE t.type WHEN 'income' THEN t.amountMinor ELSE -t.amountMinor END), 0) AS balance,
       COUNT(t.id) AS txCount
     FROM "Account" a LEFT JOIN "Transaction" t ON t.accountId = a.id
     WHERE a.companyId = ? ${includeArchived ? "" : "AND a.archived = 0"}
     GROUP BY a.id ORDER BY a.archived ASC, a.createdAt ASC`,
    companyId,
  );
}

export function getCategories(companyId: string) {
  return all<CategoryRow>(
    `SELECT c.id, c.name, c.kind, c.color, COUNT(t.id) AS txCount
     FROM "Category" c LEFT JOIN "Transaction" t ON t.categoryId = c.id
     WHERE c.companyId = ? GROUP BY c.id ORDER BY c.kind DESC, c.name COLLATE NOCASE ASC`,
    companyId,
  );
}

const TX_SELECT = `SELECT t.id, t.type, t.amountMinor, t.currency, t.date, t.payee, t.note, t.accountId,
  a.name AS accountName, a.color AS accountColor, t.categoryId, c.name AS categoryName, c.color AS categoryColor
  FROM "Transaction" t JOIN "Account" a ON a.id = t.accountId LEFT JOIN "Category" c ON c.id = t.categoryId`;

export type TxFilter = { type?: string; account?: string; category?: string; month?: string; q?: string };

function txWhere(companyId: string, f: TxFilter) {
  const where = ["t.companyId = ?"];
  const params: unknown[] = [companyId];
  if (f.type === "income" || f.type === "expense") { where.push("t.type = ?"); params.push(f.type); }
  if (f.account) { where.push("t.accountId = ?"); params.push(f.account); }
  if (f.category === "none") where.push("t.categoryId IS NULL AND t.payee NOT LIKE 'Staff: %'");
  else if (f.category === "staff") where.push("t.categoryId IS NULL AND t.payee LIKE 'Staff: %'");
  else if (f.category) { where.push("t.categoryId = ?"); params.push(f.category); }
  if (f.month && /^\d{4}-\d{2}$/.test(f.month)) { where.push("substr(t.date, 1, 7) = ?"); params.push(f.month); }
  if (f.q) { where.push("(t.payee LIKE ? OR t.note LIKE ?)"); params.push(`%${f.q}%`, `%${f.q}%`); }
  return { sql: where.join(" AND "), params };
}

export async function getTransactions(companyId: string, f: TxFilter, page: number, pageSize = 50) {
  const w = txWhere(companyId, f);
  const [rows, totals] = await Promise.all([
    all<TxRow>(`${TX_SELECT} WHERE ${w.sql} ORDER BY t.date DESC, t.createdAt DESC LIMIT ? OFFSET ?`, ...w.params, pageSize, (page - 1) * pageSize),
    all<{ currency: string; n: number; income: number; expense: number }>(
      `SELECT t.currency, COUNT(*) AS n,
         SUM(CASE WHEN t.type='income' THEN t.amountMinor ELSE 0 END) AS income,
         SUM(CASE WHEN t.type='expense' THEN t.amountMinor ELSE 0 END) AS expense
       FROM "Transaction" t WHERE ${w.sql} GROUP BY t.currency`, ...w.params),
  ]);
  return { rows, totals, count: totals.reduce((s, t) => s + t.n, 0) };
}

export function getRecentTransactions(companyId: string, limit = 8) {
  return all<TxRow>(`${TX_SELECT} WHERE t.companyId = ? ORDER BY t.date DESC, t.createdAt DESC LIMIT ?`, companyId, limit);
}

export type MonthTotals = { month: string; currency: string; income: number; expense: number };

/** Income/expense per month per currency for the last `months` months, ending at `currentMonth`. */
export async function getMonthlyTotals(companyId: string, currentMonth: string, months = 6) {
  const from = addMonths(currentMonth, -(months - 1));
  return all<MonthTotals>(
    `SELECT substr(date, 1, 7) AS month, currency,
       SUM(CASE WHEN type='income' THEN amountMinor ELSE 0 END) AS income,
       SUM(CASE WHEN type='expense' THEN amountMinor ELSE 0 END) AS expense
     FROM "Transaction" WHERE companyId = ? AND substr(date, 1, 7) BETWEEN ? AND ?
     GROUP BY month, currency ORDER BY month`,
    companyId, from, currentMonth,
  );
}

export type Breakdown = { key: string; name: string; color: string; currency: string; total: number };

/** Spending per category in a month. Uncategorized staff payments are grouped as "Staff payments". */
export function getCategoryBreakdown(companyId: string, month: string, kind: "income" | "expense") {
  return all<Breakdown>(
    `SELECT
       CASE WHEN t.categoryId IS NOT NULL THEN t.categoryId WHEN t.payee LIKE 'Staff: %' THEN 'staff' ELSE 'none' END AS key,
       CASE WHEN t.categoryId IS NOT NULL THEN c.name WHEN t.payee LIKE 'Staff: %' THEN 'Staff payments' ELSE 'Uncategorized' END AS name,
       CASE WHEN t.categoryId IS NOT NULL THEN c.color WHEN t.payee LIKE 'Staff: %' THEN '#fb7185' ELSE '#64748b' END AS color,
       t.currency, SUM(t.amountMinor) AS total
     FROM "Transaction" t LEFT JOIN "Category" c ON c.id = t.categoryId
     WHERE t.companyId = ? AND t.type = ? AND substr(t.date, 1, 7) = ?
     GROUP BY key, t.currency ORDER BY total DESC`,
    companyId, kind, month,
  );
}

export type StaffRow = {
  id: string; name: string; phone: string; role: string; note: string;
  currency: string | null; given: number; returned: number; entries: number; lastDate: string | null;
};

/** One row per staff member per currency (staff with no entries get one row with currency = null). */
export function getStaffSummary(companyId: string) {
  return all<StaffRow>(
    `SELECT s.id, s.name, s.phone, s.role, s.note, x.currency,
       COALESCE(SUM(CASE WHEN x.type='give' THEN x.amountMinor END), 0) AS given,
       COALESCE(SUM(CASE WHEN x.type='return' THEN x.amountMinor END), 0) AS returned,
       COUNT(x.id) AS entries, MAX(x.date) AS lastDate
     FROM "Staff" s LEFT JOIN "StaffTransaction" x ON x.staffId = s.id
     WHERE s.companyId = ? GROUP BY s.id, x.currency ORDER BY s.name COLLATE NOCASE`,
    companyId,
  );
}
