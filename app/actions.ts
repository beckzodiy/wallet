"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { all, batch, dayTs, first, newId, nowTs, run } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/crypto";
import { COMPANY_COOKIE, createSession, destroySession, requireUser } from "@/lib/auth";
import { createCompanyForUser, getWorkspace } from "@/lib/workspace";
import { removeAdminStmts } from "@/lib/admins";
import { formatMoney, parseAmount, toMinor } from "@/lib/money";
import { balanceSentence, notifyStaff, staffBalances } from "@/lib/notify";
import { dayLabel } from "@/lib/dates";
import { STAFF_PAYEE_PREFIX } from "@/lib/finance";
import { parseRate } from "@/lib/rates";

export type ActionState = { error?: string; ok?: boolean; at?: number } | undefined;

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v.trim() : "";
};
const ok = (): ActionState => {
  revalidatePath("/", "layout");
  return { ok: true, at: Date.now() };
};
const fail = (error: string): ActionState => ({ error, at: Date.now() });
const isColor = (c: string) => /^#[0-9a-fA-F]{6}$/.test(c);
const validCurrency = (c: string) => /^[A-Z]{3}$/.test(c);

/* ───────────── Auth ───────────── */

export async function loginAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const email = str(fd, "email").toLowerCase();
  const password = String(fd.get("password") ?? "");
  if (!email || !password) return fail("Enter your email and password.");
  if (!email.includes("@")) {
    // Staff admins sign in with their staff username and password.
    const admin = await first<{ userId: string; companyId: string; passwordHash: string }>(
      `SELECT a.userId, a.companyId, l.passwordHash FROM "StaffLogin" l
       JOIN "StaffAdmin" a ON a.staffId = l.staffId
       JOIN "Membership" m ON m.userId = a.userId AND m.companyId = a.companyId AND m.role = 'admin'
       WHERE l.username = ?`, email);
    if (!admin || !(await verifyPassword(password, admin.passwordHash))) return fail("Wrong username or password. Staff without admin access sign in at /me/login.");
    await createSession(admin.userId);
    (await cookies()).set(COMPANY_COOKIE, admin.companyId, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 31536000 });
    redirect("/dashboard");
  }
  const user = await first<{ id: string; passwordHash: string }>(`SELECT id, passwordHash FROM "User" WHERE email = ?`, email);
  if (!user || !(await verifyPassword(password, user.passwordHash))) return fail("Wrong email or password.");
  await createSession(user.id);
  redirect("/dashboard");
}

export async function registerAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const name = str(fd, "name");
  const email = str(fd, "email").toLowerCase();
  const password = String(fd.get("password") ?? "");
  if (!name || !email || !password) return fail("All fields are required.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Enter a valid email.");
  if (password.length < 8) return fail("Password must be at least 8 characters.");
  if (await first(`SELECT id FROM "User" WHERE email = ?`, email)) return fail("An account with this email already exists.");
  const id = newId();
  const ts = nowTs();
  await run(
    `INSERT INTO "User" (id, email, name, passwordHash, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?)`,
    id, email, name, await hashPassword(password), ts, ts,
  );
  await createSession(id);
  redirect("/onboarding");
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}

/* ───────────── Companies ───────────── */

export async function createCompanyAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const name = str(fd, "name");
  const currency = str(fd, "currency") || "USD";
  if (!name) return fail("Company name is required.");
  if (!validCurrency(currency)) return fail("Pick a currency.");
  const id = await createCompanyForUser(user.id, name, currency);
  (await cookies()).set(COMPANY_COOKIE, id, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 31536000 });
  redirect("/dashboard");
}

export async function switchCompanyAction(fd: FormData) {
  const user = await requireUser();
  const id = str(fd, "companyId");
  const member = await first(`SELECT id FROM "Membership" WHERE userId = ? AND companyId = ?`, user.id, id);
  if (member) (await cookies()).set(COMPANY_COOKIE, id, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 31536000 });
  revalidatePath("/", "layout");
}

export async function updateCompanyAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const ws = await getWorkspace();
  const name = str(fd, "name");
  const currency = str(fd, "currency");
  if (!name) return fail("Company name is required.");
  if (!validCurrency(currency)) return fail("Pick a currency.");
  await run(`UPDATE "Company" SET name = ?, defaultCurrency = ?, updatedAt = ? WHERE id = ?`, name, currency, nowTs(), ws.company.id);
  return ok();
}

export async function updateProfileAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const name = str(fd, "name");
  if (!name) return fail("Name is required.");
  await run(`UPDATE "User" SET name = ?, updatedAt = ? WHERE id = ?`, name, nowTs(), user.id);
  return ok();
}

export async function changePasswordAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("next") ?? "");
  if (next.length < 8) return fail("New password must be at least 8 characters.");
  const row = await first<{ passwordHash: string }>(`SELECT passwordHash FROM "User" WHERE id = ?`, user.id);
  if (!row || !(await verifyPassword(current, row.passwordHash))) return fail("Current password is wrong.");
  await run(`UPDATE "User" SET passwordHash = ?, updatedAt = ? WHERE id = ?`, await hashPassword(next), nowTs(), user.id);
  return ok();
}

/* ───────────── Transactions ───────────── */

export async function saveTransactionAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const ws = await getWorkspace();
  const id = str(fd, "id");
  const type = str(fd, "type");
  const date = str(fd, "date");
  const accountId = str(fd, "accountId");
  const categoryId = str(fd, "categoryId") || null;
  const amount = parseAmount(fd.get("amount"));
  if (type !== "income" && type !== "expense") return fail("Choose income or expense.");
  if (!accountId || !date) return fail("Please fill in all required fields.");
  if (!(amount > 0)) return fail("Amount must be a positive number.");
  const account = await first<{ currency: string }>(`SELECT currency FROM "Account" WHERE id = ? AND companyId = ?`, accountId, ws.company.id);
  if (!account) return fail("Account not found.");
  if (categoryId && !(await first(`SELECT id FROM "Category" WHERE id = ? AND companyId = ?`, categoryId, ws.company.id)))
    return fail("Category not found.");
  // A transaction always uses its account's currency, so balances never mix currencies.
  const currency = account.currency;
  const minor = toMinor(amount, currency);
  let ts: string;
  try { ts = dayTs(date); } catch { return fail("Invalid date."); }
  const payee = str(fd, "payee");
  const note = str(fd, "note");
  if (id) {
    const res = await run(
      `UPDATE "Transaction" SET type=?, accountId=?, categoryId=?, amountMinor=?, currency=?, date=?, payee=?, note=?, updatedAt=?
       WHERE id = ? AND companyId = ?`,
      type, accountId, categoryId, minor, currency, ts, payee, note, nowTs(), id, ws.company.id,
    );
    if (!res.meta.changes) return fail("Transaction not found.");
  } else {
    const now = nowTs();
    await run(
      `INSERT INTO "Transaction" (id, companyId, accountId, categoryId, userId, type, amountMinor, currency, date, payee, note, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      newId(), ws.company.id, accountId, categoryId, ws.user.id, type, minor, currency, ts, payee, note, now, now,
    );
  }
  return ok();
}

export async function deleteTransactionAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const ws = await getWorkspace();
  await run(`DELETE FROM "Transaction" WHERE id = ? AND companyId = ?`, str(fd, "id"), ws.company.id);
  return ok();
}

/* ───────────── Accounts ───────────── */

export async function saveAccountAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const ws = await getWorkspace();
  const id = str(fd, "id");
  const name = str(fd, "name");
  const type = str(fd, "type") || "cash";
  const color = str(fd, "color") || "#3ee0a2";
  const rawOpening = str(fd, "openingBalance");
  if (!name) return fail("Account name is required.");
  if (!["cash", "bank", "card", "savings", "other"].includes(type)) return fail("Invalid account type.");
  if (!isColor(color)) return fail("Invalid color.");
  const negative = rawOpening.startsWith("-");
  const opening = rawOpening ? parseAmount(rawOpening.replace(/^-/, "")) : 0;
  if (Number.isNaN(opening)) return fail("Opening balance must be a number.");
  const now = nowTs();
  if (id) {
    const acc = await first<{ currency: string }>(`SELECT currency FROM "Account" WHERE id = ? AND companyId = ?`, id, ws.company.id);
    if (!acc) return fail("Account not found.");
    // The currency can change only while nothing has been recorded in the account.
    let currency = acc.currency;
    const wanted = str(fd, "currency");
    if (wanted && wanted !== acc.currency) {
      if (!validCurrency(wanted)) return fail("Pick a currency.");
      const used = await first<{ n: number }>(
        `SELECT (SELECT COUNT(*) FROM "Transaction" WHERE accountId = ?) + (SELECT COUNT(*) FROM "StaffTransaction" WHERE accountId = ?) AS n`, id, id);
      if (used && used.n > 0) return fail("This account already has transactions, so its currency can't change. Create a new account for the other currency.");
      currency = wanted;
    }
    await run(
      `UPDATE "Account" SET name=?, type=?, currency=?, color=?, openingBalance=?, updatedAt=? WHERE id=? AND companyId=?`,
      name, type, currency, color, toMinor(negative ? -opening : opening, currency), now, id, ws.company.id,
    );
  } else {
    const currency = str(fd, "currency") || ws.company.defaultCurrency;
    if (!validCurrency(currency)) return fail("Pick a currency.");
    await run(
      `INSERT INTO "Account" (id, companyId, name, type, currency, color, openingBalance, archived, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      newId(), ws.company.id, name, type, currency, color, toMinor(negative ? -opening : opening, currency), now, now,
    );
  }
  return ok();
}

export async function saveRatesAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const ws = await getWorkspace();
  const base = ws.company.defaultCurrency;
  const rows: [string, number][] = [];
  for (const [k, v] of fd.entries()) {
    if (!k.startsWith("rate_")) continue;
    const cur = k.slice(5);
    if (!validCurrency(cur) || cur === base) continue;
    if (typeof v === "string" && v.trim() === "") continue;
    const rate = parseRate(v);
    if (!(rate > 0) || rate > 1e9) return fail(`Enter how many ${base} one ${cur} is worth.`);
    rows.push([cur, rate]);
  }
  const now = nowTs();
  try {
    await batch(rows.map(([cur, rate]) => [
      `INSERT INTO "CurrencyRate" (companyId, currency, rate, updatedAt) VALUES (?, ?, ?, ?)
       ON CONFLICT(companyId, currency) DO UPDATE SET rate = excluded.rate, updatedAt = excluded.updatedAt`,
      ws.company.id, cur, rate, now,
    ]));
  } catch {
    return fail("Rates can't be saved yet: the database needs its one-time update for currency rates.");
  }
  return ok();
}

export async function archiveAccountAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const ws = await getWorkspace();
  await run(
    `UPDATE "Account" SET archived = CASE archived WHEN 0 THEN 1 ELSE 0 END, updatedAt = ? WHERE id = ? AND companyId = ?`,
    nowTs(), str(fd, "id"), ws.company.id,
  );
  return ok();
}

export async function deleteAccountAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const ws = await getWorkspace();
  const id = str(fd, "id");
  const used = await first<{ n: number }>(`SELECT COUNT(*) AS n FROM "Transaction" WHERE accountId = ?`, id);
  if (used && used.n > 0) return fail(`This account has ${used.n} transactions. Archive it instead, so history is kept.`);
  await run(`DELETE FROM "Account" WHERE id = ? AND companyId = ?`, id, ws.company.id);
  return ok();
}

/* ───────────── Categories ───────────── */

export async function saveCategoryAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const ws = await getWorkspace();
  const id = str(fd, "id");
  const name = str(fd, "name");
  const kind = str(fd, "kind");
  const color = str(fd, "color") || "#64748b";
  if (!name) return fail("Category name is required.");
  if (kind !== "income" && kind !== "expense") return fail("Choose income or expense.");
  if (!isColor(color)) return fail("Invalid color.");
  if (id) {
    await run(`UPDATE "Category" SET name=?, kind=?, color=? WHERE id=? AND companyId=?`, name, kind, color, id, ws.company.id);
  } else {
    await run(
      `INSERT INTO "Category" (id, companyId, name, kind, color, createdAt) VALUES (?, ?, ?, ?, ?, ?)`,
      newId(), ws.company.id, name, kind, color, nowTs(),
    );
  }
  return ok();
}

export async function deleteCategoryAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const ws = await getWorkspace();
  const id = str(fd, "id");
  // Transactions keep existing but become uncategorized.
  await batch([
    [`UPDATE "Transaction" SET categoryId = NULL WHERE categoryId = ? AND companyId = ?`, id, ws.company.id],
    [`DELETE FROM "Category" WHERE id = ? AND companyId = ?`, id, ws.company.id],
  ]);
  return ok();
}

/* ───────────── Staff ───────────── */

export async function saveStaffAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const ws = await getWorkspace();
  const id = str(fd, "id");
  const name = str(fd, "name");
  const role = str(fd, "role") || "Staff";
  const phone = str(fd, "phone");
  const note = str(fd, "note");
  if (!name) return fail("Staff name is required.");
  const now = nowTs();
  if (id) {
    await run(`UPDATE "Staff" SET name=?, role=?, phone=?, note=?, updatedAt=? WHERE id=? AND companyId=?`, name, role, phone, note, now, id, ws.company.id);
  } else {
    await run(
      `INSERT INTO "Staff" (id, companyId, name, phone, role, note, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      newId(), ws.company.id, name, phone, role, note, now, now,
    );
  }
  return ok();
}

export async function deleteStaffAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const ws = await getWorkspace();
  const id = str(fd, "id");
  const open = await all<{ currency: string; bal: number }>(
    `SELECT currency, SUM(CASE type WHEN 'give' THEN amountMinor ELSE -amountMinor END) AS bal
     FROM "StaffTransaction" WHERE staffId = ? AND companyId = ? GROUP BY currency HAVING bal != 0`,
    id, ws.company.id,
  );
  if (open.length && str(fd, "confirm") !== "yes")
    return fail("This person still has an open balance. Settle it first, or confirm deletion.");
  // Ledger rows cascade; mirrored cash-flow transactions stay, because that money really moved.
  // If they were an admin, take that away first (membership + sessions).
  const adminStmts = await removeAdminStmts(id, ws.company.id);
  if (adminStmts.length) await batch(adminStmts);
  await run(`DELETE FROM "Staff" WHERE id = ? AND companyId = ?`, id, ws.company.id);
  redirect("/staff");
}

export async function recordStaffEntryAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const ws = await getWorkspace();
  const staffId = str(fd, "staffId");
  const type = str(fd, "type");
  const date = str(fd, "date");
  const accountId = str(fd, "accountId") || null;
  const note = str(fd, "note");
  const amount = parseAmount(fd.get("amount"));
  if (type !== "give" && type !== "return") return fail("Invalid entry type.");
  if (!(amount > 0)) return fail("Amount must be greater than 0.");
  let ts: string;
  try { ts = dayTs(date); } catch { return fail("Invalid date."); }
  const staff = await first<{ name: string }>(`SELECT name FROM "Staff" WHERE id = ? AND companyId = ?`, staffId, ws.company.id);
  if (!staff) return fail("Staff member not found.");

  let currency = str(fd, "currency") || ws.company.defaultCurrency;
  if (accountId) {
    const acc = await first<{ currency: string }>(`SELECT currency FROM "Account" WHERE id = ? AND companyId = ?`, accountId, ws.company.id);
    if (!acc) return fail("Account not found.");
    currency = acc.currency; // money comes out of / goes into this account, so use its currency
  }
  if (!validCurrency(currency)) return fail("Pick a currency.");
  const minor = toMinor(amount, currency);
  const now = nowTs();
  const stmts: [string, ...unknown[]][] = [[
    `INSERT INTO "StaffTransaction" (id, companyId, staffId, accountId, type, amountMinor, currency, date, note, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    newId(), ws.company.id, staffId, accountId, type, minor, currency, ts, note, now, now,
  ]];
  if (accountId) {
    // Mirror into the cash book, exactly like the previous app did.
    stmts.push([
      `INSERT INTO "Transaction" (id, companyId, accountId, categoryId, userId, type, amountMinor, currency, date, payee, note, createdAt, updatedAt)
       VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      newId(), ws.company.id, accountId, ws.user.id, type === "give" ? "expense" : "income", minor, currency, ts,
      STAFF_PAYEE_PREFIX + staff.name,
      note ? `Staff ledger: ${note}` : `Staff ${type === "give" ? "advance" : "repayment"}: ${staff.name}`,
      now, now,
    ]);
  }
  await batch(stmts);
  await notifyStaff(staffId, type === "give" ? `You received ${formatMoney(minor, currency)}` : `Return recorded: ${formatMoney(minor, currency)}`,
    `${dayLabel(ts)}${note ? ` · ${note}` : ""}. ${balanceSentence(await staffBalances(staffId))}`);
  return ok();
}

export async function deleteStaffEntryAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const ws = await getWorkspace();
  const id = str(fd, "id");
  const e = await first<{ staffId: string; accountId: string | null; type: string; amountMinor: number; currency: string; date: string; note: string; name: string }>(
    `SELECT x.staffId, x.accountId, x.type, x.amountMinor, x.currency, x.date, x.note, s.name FROM "StaffTransaction" x
     JOIN "Staff" s ON s.id = x.staffId WHERE x.id = ? AND x.companyId = ?`,
    id, ws.company.id,
  );
  if (!e) return fail("Entry not found.");
  const stmts: [string, ...unknown[]][] = [[`DELETE FROM "StaffTransaction" WHERE id = ?`, id]];
  if (e.accountId) {
    // The old app forgot this, leaving the account balance wrong. Remove the one matching mirror row.
    stmts.push([
      `DELETE FROM "Transaction" WHERE id = (
         SELECT id FROM "Transaction" WHERE companyId = ? AND accountId = ? AND categoryId IS NULL
           AND type = ? AND amountMinor = ? AND date = ? AND payee LIKE 'Staff: %'
         ORDER BY (note = ? OR note = ?) DESC, createdAt DESC LIMIT 1)`,
      ws.company.id, e.accountId, e.type === "give" ? "expense" : "income", e.amountMinor, e.date,
      `Staff ledger: ${e.note}`, `Staff ${e.type === "give" ? "advance" : "repayment"}: ${e.name}`,
    ]);
  }
  await batch(stmts);
  await notifyStaff(e.staffId, "Entry removed",
    `${e.type === "give" ? "Payment" : "Return"} of ${formatMoney(e.amountMinor, e.currency)} on ${dayLabel(e.date)} was removed. ${balanceSentence(await staffBalances(e.staffId))}`);
  return ok();
}
