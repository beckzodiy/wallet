import "server-only";
import { all, first } from "./db";

type Stmt = [string, ...unknown[]];

export const MANAGER_ROLES = ["owner", "admin"];
export const canManage = (role: string) => MANAGER_ROLES.includes(role);
/** Synthetic login email for a staff admin's user row. Can't collide with a real sign-up (no real TLD). */
export const staffAdminEmail = (staffId: string) => `${staffId}@staff.wallet`;

/** Statements that end every admin session for this staff member's linked user (if any). */
export async function endAdminSessions(staffId: string): Promise<Stmt[]> {
  const row = await first<{ userId: string }>(`SELECT userId FROM "StaffAdmin" WHERE staffId = ?`, staffId);
  return row ? [[`DELETE FROM "Session" WHERE userId = ?`, row.userId]] : [];
}

/** Statements that take admin away from a staff member: membership, link and sessions. Never touches an owner. */
export async function removeAdminStmts(staffId: string, companyId: string): Promise<Stmt[]> {
  const row = await first<{ userId: string }>(`SELECT userId FROM "StaffAdmin" WHERE staffId = ? AND companyId = ?`, staffId, companyId);
  if (!row) return [];
  return [
    [`DELETE FROM "Membership" WHERE userId = ? AND companyId = ? AND role = 'admin'`, row.userId, companyId],
    [`DELETE FROM "Session" WHERE userId = ?`, row.userId],
    [`DELETE FROM "StaffAdmin" WHERE staffId = ?`, staffId],
  ];
}

export async function adminStaffIds(companyId: string) {
  const rows = await all<{ staffId: string }>(`SELECT staffId FROM "StaffAdmin" WHERE companyId = ?`, companyId);
  return new Set(rows.map((r) => r.staffId));
}

