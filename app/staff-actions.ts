"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { all, batch, dayTs, first, newId, nowTs, run } from "@/lib/db";
import { parseAmount } from "@/lib/money";
import { WASTE_REASONS, isStorage } from "@/lib/supplies";
import { hashPassword, verifyPassword } from "@/lib/crypto";
import { getWorkspace } from "@/lib/workspace";
import { canManage, endAdminSessions, removeAdminStmts, staffAdminEmail } from "@/lib/admins";
import { createStaffSession, destroyStaffSession, requireStaffMe } from "@/lib/staff-auth";
import type { ActionState } from "./actions";

const str = (fd: FormData, k: string) => (typeof fd.get(k) === "string" ? String(fd.get(k)).trim() : "");
const fail = (error: string): ActionState => ({ error, at: Date.now() });

/* ── Admin side: give a staff member portal access ── */

export async function setStaffLoginAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const ws = await getWorkspace();
  const staffId = str(fd, "staffId");
  const username = str(fd, "username").toLowerCase();
  const password = String(fd.get("password") ?? "");
  if (!(await first(`SELECT id FROM "Staff" WHERE id = ? AND companyId = ?`, staffId, ws.company.id))) return fail("Staff member not found.");
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) return fail("Username: 3–32 letters, numbers, dot, dash or underscore.");
  if (password.length < 6) return fail("Password must be at least 6 characters.");
  const taken = await first<{ staffId: string }>(`SELECT staffId FROM "StaffLogin" WHERE username = ?`, username);
  if (taken && taken.staffId !== staffId) return fail("That username is taken. Try another.");
  const now = nowTs();
  await batch([
    [`INSERT INTO "StaffLogin" (staffId, username, passwordHash, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(staffId) DO UPDATE SET username = excluded.username, passwordHash = excluded.passwordHash, updatedAt = excluded.updatedAt`,
      staffId, username, await hashPassword(password), now, now],
    // New password → sign out their old devices (admin sessions too).
    [`DELETE FROM "StaffSession" WHERE staffId = ?`, staffId],
    ...(await endAdminSessions(staffId)),
  ]);
  revalidatePath("/staff", "layout");
  return { ok: true, at: Date.now() };
}

export async function revokeStaffLoginAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const ws = await getWorkspace();
  const staffId = str(fd, "staffId");
  if (!(await first(`SELECT id FROM "Staff" WHERE id = ? AND companyId = ?`, staffId, ws.company.id))) return fail("Staff member not found.");
  // Removes only the login and its sessions. The ledger is untouched.
  // Without a login they can't sign in as admin either, so admin is taken away too.
  await batch([
    [`DELETE FROM "StaffSession" WHERE staffId = ?`, staffId],
    [`DELETE FROM "StaffLogin" WHERE staffId = ?`, staffId],
    ...(await removeAdminStmts(staffId, ws.company.id)),
  ]);
  revalidatePath("/staff", "layout");
  return { ok: true, at: Date.now() };
}

/* ── Admin side: make a staff member a workspace admin ── */

export async function makeStaffAdminAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const ws = await getWorkspace();
  if (!canManage(ws.role)) return fail("Only the owner or an admin can do this.");
  const staffId = str(fd, "staffId");
  const staff = await first<{ id: string; name: string }>(`SELECT id, name FROM "Staff" WHERE id = ? AND companyId = ?`, staffId, ws.company.id);
  if (!staff) return fail("Staff member not found.");
  if (!(await first(`SELECT staffId FROM "StaffLogin" WHERE staffId = ?`, staffId))) return fail(`Give ${staff.name} a login first (Staff portal access, above).`);
  if (await first(`SELECT staffId FROM "StaffAdmin" WHERE staffId = ?`, staffId)) return { ok: true, at: Date.now() };
  const email = staffAdminEmail(staffId);
  const now = nowTs();
  const existing = await first<{ id: string }>(`SELECT id FROM "User" WHERE email = ?`, email);
  const userId = existing?.id ?? newId();
  await batch([
    ...(existing ? [] : [[`INSERT INTO "User" (id, email, name, passwordHash, createdAt, updatedAt) VALUES (?, ?, ?, '!', ?, ?)`, userId, email, staff.name, now, now] as [string, ...unknown[]]]),
    [`INSERT INTO "Membership" (id, userId, companyId, role, createdAt) VALUES (?, ?, ?, 'admin', ?) ON CONFLICT(userId, companyId) DO NOTHING`, newId(), userId, ws.company.id, now],
    [`INSERT INTO "StaffAdmin" (staffId, userId, companyId, createdAt) VALUES (?, ?, ?, ?)`, staffId, userId, ws.company.id, now],
  ]);
  revalidatePath("/staff", "layout");
  return { ok: true, at: Date.now() };
}

export async function removeStaffAdminAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const ws = await getWorkspace();
  if (!canManage(ws.role)) return fail("Only the owner or an admin can do this.");
  const staffId = str(fd, "staffId");
  if (!(await first(`SELECT id FROM "Staff" WHERE id = ? AND companyId = ?`, staffId, ws.company.id))) return fail("Staff member not found.");
  // Only removes role 'admin' memberships, so the owner can never be removed this way.
  await batch(await removeAdminStmts(staffId, ws.company.id));
  revalidatePath("/staff", "layout");
  return { ok: true, at: Date.now() };
}

/* ── Staff side ── */

export async function staffLoginAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const username = str(fd, "username").toLowerCase();
  const password = String(fd.get("password") ?? "");
  if (!username || !password) return fail("Enter your username and password.");
  const row = await first<{ staffId: string; passwordHash: string }>(`SELECT staffId, passwordHash FROM "StaffLogin" WHERE username = ?`, username);
  if (!row || !(await verifyPassword(password, row.passwordHash))) return fail("Wrong username or password.");
  await createStaffSession(row.staffId);
  redirect("/me");
}

export async function staffLogoutAction() {
  await destroyStaffSession();
  redirect("/me/login");
}

export async function markNotificationsReadAction() {
  const me = await requireStaffMe();
  await run(`UPDATE "StaffNotification" SET readAt = ? WHERE staffId = ? AND readAt IS NULL`, nowTs(), me.id);
  revalidatePath("/me");
}

/* ── Supplies: admin chooses kitchens, staff log use / waste / counts ── */

export async function setStaffKitchensAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const ws = await getWorkspace();
  const staffId = str(fd, "staffId");
  if (!(await first(`SELECT id FROM "Staff" WHERE id = ? AND companyId = ?`, staffId, ws.company.id))) return fail("Staff member not found.");
  const wanted = fd.getAll("kitchenId").map(String);
  const valid = await all<{ id: string }>(`SELECT id FROM "SupplyKitchen" WHERE companyId = ?`, ws.company.id);
  const ids = wanted.filter((k) => valid.some((v) => v.id === k));
  // Replaces this person's kitchen access list (permissions only; no supply data is touched).
  await batch([
    [`DELETE FROM "StaffKitchen" WHERE staffId = ?`, staffId],
    ...ids.map((k) => [`INSERT INTO "StaffKitchen" (staffId, kitchenId, createdAt) VALUES (?, ?, ?)`, staffId, k, nowTs()] as [string, ...unknown[]]),
  ]);
  revalidatePath("/staff", "layout");
  return { ok: true, at: Date.now() };
}

export async function staffRecordSupplyAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const me = await requireStaffMe();
  const itemId = str(fd, "itemId");
  const kind = str(fd, "kind");
  const qty = parseAmount(fd.get("qty"));
  const note = str(fd, "note");
  let ts: string;
  try { ts = dayTs(str(fd, "date")); } catch { return fail("Invalid date."); }
  if (!["waste", "count"].includes(kind)) return fail("You can log waste or a stock count.");
  if (Number.isNaN(qty) || (kind !== "count" && qty <= 0)) return fail(kind === "count" ? "Enter how many you counted." : "Quantity must be greater than 0.");
  const reason = kind === "waste" ? str(fd, "reason") : "";
  if (kind === "waste" && !WASTE_REASONS.includes(reason)) return fail("Pick why it was wasted.");
  // Only items in kitchens this person is assigned to.
  const item = await first<{ companyId: string; kitchenName: string }>(
    `SELECT i.companyId, k.name AS kitchenName FROM "SupplyItem" i JOIN "StaffKitchen" sk ON sk.kitchenId = i.kitchenId
     JOIN "SupplyKitchen" k ON k.id = i.kitchenId WHERE i.id = ? AND sk.staffId = ? AND i.archived = 0`, itemId, me.id);
  if (!item || item.companyId !== me.companyId) return fail("You don't have access to this item.");
  if (kind === "count" && !isStorage(item.kitchenName)) return fail("Only the storage room keeps stock to count.");
  await run(
    `INSERT INTO "SupplyMove" (id, companyId, itemId, kind, qty, costMinor, currency, date, reason, note, transactionId, userId, staffId, createdAt)
     VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, NULL, NULL, ?, ?)`,
    newId(), me.companyId, itemId, kind, qty, me.defaultCurrency, ts, reason, note, me.id, nowTs(),
  );
  revalidatePath("/me/supplies");
  revalidatePath("/supplies", "layout");
  return { ok: true, at: Date.now() };
}

/** Staff can undo their own entry on the same day only (mistakes happen); after that, ask the manager. */
export async function staffDeleteSupplyAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const me = await requireStaffMe();
  const res = await run(`DELETE FROM "SupplyMove" WHERE id = ? AND staffId = ? AND substr(createdAt, 1, 10) = ?`, str(fd, "id"), me.id, nowTs().slice(0, 10));
  if (!res.meta.changes) return fail("You can only undo your own entries from today. Ask your manager.");
  revalidatePath("/me/supplies");
  revalidatePath("/supplies", "layout");
  return { ok: true, at: Date.now() };
}
