import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { all, newId, nowTs, run } from "./db";
import { sendPush } from "./push";
import { formatMoney } from "./money";

/** Staff balance per currency: positive = staff owes the company. */
export async function staffBalances(staffId: string) {
  return all<{ currency: string; given: number; returned: number }>(
    `SELECT currency, SUM(CASE type WHEN 'give' THEN amountMinor ELSE 0 END) AS given,
       SUM(CASE type WHEN 'return' THEN amountMinor ELSE 0 END) AS returned
     FROM "StaffTransaction" WHERE staffId = ? GROUP BY currency`, staffId);
}

export function balanceSentence(rows: { currency: string; given: number; returned: number }[]) {
  const parts = rows.map((r) => ({ c: r.currency, b: r.given - r.returned })).filter((r) => r.b !== 0);
  if (parts.length === 0) return "You are fully settled.";
  return parts.map((p) => (p.b > 0 ? `You owe ${formatMoney(p.b, p.c)}` : `Company owes you ${formatMoney(-p.b, p.c)}`)).join("; ") + ".";
}

/** Store an in-app notification and push it to the staff member's devices (in the background). */
export async function notifyStaff(staffId: string, title: string, body: string) {
  await run(`INSERT INTO "StaffNotification" (id, staffId, title, body, createdAt) VALUES (?, ?, ?, ?, ?)`, newId(), staffId, title, body, nowTs());
  const subs = await all<{ id: string; endpoint: string }>(`SELECT id, endpoint FROM "StaffPushSubscription" WHERE staffId = ?`, staffId);
  if (subs.length === 0) return;
  const job = Promise.all(subs.map(async (s) => {
    // A subscription the browser revoked is useless; forget it (this is the device's push address, not ledger data).
    if ((await sendPush(s.endpoint)) === "gone") await run(`DELETE FROM "StaffPushSubscription" WHERE id = ?`, s.id);
  }));
  try {
    const { ctx } = await getCloudflareContext({ async: true });
    ctx.waitUntil(job);
  } catch {
    await job;
  }
}
