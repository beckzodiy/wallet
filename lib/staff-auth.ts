import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { first, run, newId, nowTs } from "./db";
import { randomToken, sha256Hex } from "./crypto";

// Staff portal sessions are completely separate from admin sessions.
const COOKIE = "wallet_staff_session";
const DAYS = 90;

export type StaffMe = { id: string; name: string; role: string; companyId: string; companyName: string; defaultCurrency: string; username: string };

export async function createStaffSession(staffId: string) {
  const token = randomToken(32);
  const expires = new Date(Date.now() + DAYS * 864e5);
  await run(`INSERT INTO "StaffSession" (id, tokenHash, staffId, expiresAt, createdAt) VALUES (?, ?, ?, ?, ?)`,
    newId(), await sha256Hex(token), staffId, nowTs(expires), nowTs());
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: true, sameSite: "lax", path: "/", expires });
}

export async function destroyStaffSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await run(`DELETE FROM "StaffSession" WHERE tokenHash = ?`, await sha256Hex(token));
  jar.delete(COOKIE);
}

export const getStaffMe = cache(async (): Promise<StaffMe | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  return first<StaffMe>(
    `SELECT s.id, s.name, s.role, s.companyId, c.name AS companyName, c.defaultCurrency, l.username
     FROM "StaffSession" x JOIN "Staff" s ON s.id = x.staffId JOIN "Company" c ON c.id = s.companyId
     JOIN "StaffLogin" l ON l.staffId = s.id
     WHERE x.tokenHash = ? AND x.expiresAt > ?`,
    await sha256Hex(token), nowTs(),
  );
});

export async function requireStaffMe() {
  const me = await getStaffMe();
  if (!me) redirect("/me/login");
  return me;
}
