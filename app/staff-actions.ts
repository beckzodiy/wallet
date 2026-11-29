"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { batch, first, nowTs, run } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/crypto";
import { getWorkspace } from "@/lib/workspace";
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
    // New password → sign out their old devices.
    [`DELETE FROM "StaffSession" WHERE staffId = ?`, staffId],
  ]);
  revalidatePath("/staff", "layout");
  return { ok: true, at: Date.now() };
}

export async function revokeStaffLoginAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const ws = await getWorkspace();
  const staffId = str(fd, "staffId");
  if (!(await first(`SELECT id FROM "Staff" WHERE id = ? AND companyId = ?`, staffId, ws.company.id))) return fail("Staff member not found.");
  // Removes only the login and its sessions. The ledger is untouched.
  await batch([
    [`DELETE FROM "StaffSession" WHERE staffId = ?`, staffId],
    [`DELETE FROM "StaffLogin" WHERE staffId = ?`, staffId],
  ]);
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
