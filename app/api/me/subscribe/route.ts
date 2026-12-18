import { NextResponse } from "next/server";
import { getStaffMe } from "@/lib/staff-auth";
import { newId, nowTs, run } from "@/lib/db";

export async function POST(req: Request) {
  const me = await getStaffMe();
  if (!me) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { endpoint } = (await req.json().catch(() => ({}))) as { endpoint?: string };
  if (!endpoint || !/^https:\/\//.test(endpoint) || endpoint.length > 1000) return NextResponse.json({ error: "bad endpoint" }, { status: 400 });
  await run(
    `INSERT INTO "StaffPushSubscription" (id, staffId, endpoint, createdAt) VALUES (?, ?, ?, ?)
     ON CONFLICT(endpoint) DO UPDATE SET staffId = excluded.staffId`,
    newId(), me.id, endpoint, nowTs(),
  );
  return NextResponse.json({ ok: true });
}
