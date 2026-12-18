import { NextResponse } from "next/server";
import { getStaffMe } from "@/lib/staff-auth";
import { all } from "@/lib/db";

// Called by the service worker when a push arrives, to get the text to show.
export async function GET() {
  const me = await getStaffMe();
  if (!me) return NextResponse.json({ title: "Wallet", body: "Your account was updated." });
  const [n] = await all<{ title: string; body: string }>(
    `SELECT title, body FROM "StaffNotification" WHERE staffId = ? ORDER BY createdAt DESC LIMIT 1`, me.id);
  return NextResponse.json(n ?? { title: "Wallet", body: "Your account was updated." }, { headers: { "cache-control": "no-store" } });
}
