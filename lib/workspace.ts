import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { all, batch, newId, nowTs } from "./db";
import { COMPANY_COOKIE, requireUser, type User } from "./auth";
import { slugify, todayIn } from "./dates";

export type Company = { id: string; name: string; slug: string; defaultCurrency: string };
export type Workspace = {
  user: User;
  company: Company;
  role: string;
  companies: Company[];
  tz: string;
  today: string; // YYYY-MM-DD in viewer's timezone
};

export const getWorkspace = cache(async (): Promise<Workspace> => {
  const user = await requireUser();
  const rows = await all<Company & { role: string }>(
    `SELECT c.id, c.name, c.slug, c.defaultCurrency, m.role FROM "Membership" m
     JOIN "Company" c ON c.id = m.companyId WHERE m.userId = ? ORDER BY m.createdAt ASC`,
    user.id,
  );
  if (rows.length === 0) redirect("/onboarding");
  const jar = await cookies();
  const active = jar.get(COMPANY_COOKIE)?.value;
  const current = rows.find((r) => r.id === active) ?? rows[0];
  const tz = jar.get("tz")?.value || "UTC";
  const { role, ...company } = current;
  return {
    user, company, role, tz, today: todayIn(tz),
    companies: rows.map(({ role: _r, ...c }) => c),
  };
});

export const DEFAULT_CATEGORIES: [string, "income" | "expense", string][] = [
  ["Salary", "income", "#3ee0a2"], ["Sales", "income", "#34d399"], ["Freelance", "income", "#2dd4bf"],
  ["Investment", "income", "#d4b36a"], ["Refund", "income", "#7aa2ff"], ["Other income", "income", "#a3e635"],
  ["Rent", "expense", "#f07167"], ["Payroll", "expense", "#fb7185"], ["Software", "expense", "#c084fc"],
  ["Marketing", "expense", "#fb923c"], ["Travel", "expense", "#38bdf8"], ["Food & dining", "expense", "#fbbf24"],
  ["Utilities", "expense", "#94a3b8"], ["Taxes", "expense", "#f43f5e"], ["Supplies", "expense", "#a78bfa"],
  ["Other expense", "expense", "#64748b"],
];

export async function createCompanyForUser(userId: string, name: string, currency: string) {
  const id = newId();
  const ts = nowTs();
  await batch([
    [`INSERT INTO "Company" (id, name, slug, defaultCurrency, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?)`, id, name.trim(), slugify(name), currency, ts, ts],
    [`INSERT INTO "Membership" (id, userId, companyId, role, createdAt) VALUES (?, ?, ?, 'owner', ?)`, newId(), userId, id, ts],
    [`INSERT INTO "Account" (id, companyId, name, type, currency, color, openingBalance, archived, createdAt, updatedAt) VALUES (?, ?, 'Cash', 'cash', ?, '#3ee0a2', 0, 0, ?, ?)`, newId(), id, currency, ts, ts],
    ...DEFAULT_CATEGORIES.map(([n, k, c]) => [`INSERT INTO "Category" (id, companyId, name, kind, color, createdAt) VALUES (?, ?, ?, ?, ?, ?)`, newId(), id, n, k, c, ts] as [string, ...unknown[]]),
  ]);
  return id;
}
