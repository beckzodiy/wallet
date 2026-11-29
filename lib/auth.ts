import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { first, run, newId, nowTs } from "./db";
import { randomToken, sha256Hex } from "./crypto";

// Same cookie names as the previous app, so existing logins stay valid.
const SESSION_COOKIE = "wallet_session";
export const COMPANY_COOKIE = "wallet_company";
const SESSION_DAYS = 30;

export type User = { id: string; email: string; name: string };

export async function createSession(userId: string) {
  const token = randomToken(32);
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5);
  await run(
    `INSERT INTO "Session" (id, tokenHash, userId, expiresAt, createdAt) VALUES (?, ?, ?, ?, ?)`,
    newId(), await sha256Hex(token), userId, nowTs(expires), nowTs(),
  );
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, secure: true, sameSite: "lax", path: "/", expires });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await run(`DELETE FROM "Session" WHERE tokenHash = ?`, await sha256Hex(token));
  jar.delete(SESSION_COOKIE);
}

export const getUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return first<User>(
    `SELECT u.id, u.email, u.name FROM "Session" s JOIN "User" u ON u.id = s.userId
     WHERE s.tokenHash = ? AND s.expiresAt > ?`,
    await sha256Hex(token), nowTs(),
  );
});

export async function requireUser() {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}
