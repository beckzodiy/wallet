import Link from "next/link";
import { cookies } from "next/headers";
import { requireStaffMe } from "@/lib/staff-auth";
import { all } from "@/lib/db";
import { dayLabel, todayIn } from "@/lib/dates";
import { isStorage, qtyUnit } from "@/lib/supplies";
import { StaffUndoMove, SupplyMoveDialog } from "@/components/supply-forms";
import { Logo } from "@/components/auth-form";

export const metadata = { title: "Supplies", manifest: "/manifest.webmanifest" };

type Row = { id: string; name: string; unit: string; category: string; kitchenId: string; kitchenName: string };
type Mine = { id: string; kind: string; qty: number; reason: string; note: string; date: string; createdAt: string; itemName: string; unit: string };

const KIND = { use: "Used", waste: "Wasted", count: "Counted" } as Record<string, string>;

export default async function StaffSupplies() {
  const me = await requireStaffMe();
  const today = todayIn((await cookies()).get("tz")?.value || "UTC");
  const [items, mine] = await Promise.all([
    all<Row>(`SELECT i.id, i.name, i.unit, i.category, k.id AS kitchenId, k.name AS kitchenName
      FROM "SupplyItem" i JOIN "SupplyKitchen" k ON k.id = i.kitchenId JOIN "StaffKitchen" sk ON sk.kitchenId = k.id
      WHERE sk.staffId = ? AND i.archived = 0 ORDER BY k.name, i.category, i.name`, me.id),
    all<Mine>(`SELECT m.id, m.kind, m.qty, m.reason, m.note, m.date, m.createdAt, i.name AS itemName, i.unit
      FROM "SupplyMove" m JOIN "SupplyItem" i ON i.id = m.itemId WHERE m.staffId = ? ORDER BY m.createdAt DESC LIMIT 30`, me.id),
  ]);
  const kitchens = [...new Map(items.map((i) => [i.kitchenId, i.kitchenName])).entries()];
  const utcToday = new Date().toISOString().slice(0, 10);

  return (
    <div className="mx-auto min-h-dvh max-w-xl px-4 pb-16 pt-5">
      <header className="mb-6 flex items-center gap-3">
        <Logo size={34} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">Kitchen supplies</p>
          <p className="truncate text-xs text-muted">{me.name} · {me.companyName}</p>
        </div>
        <Link href="/me" className="btn-ghost px-3 py-2 text-xs">My balance</Link>
      </header>

      {kitchens.length === 0 ? (
        <p className="card p-8 text-center text-sm text-muted">You don&apos;t have access to any kitchen yet. Ask your manager.</p>
      ) : (
        <>
          <p className="mb-4 text-sm text-muted">Log what is <b className="text-ink">wasted</b>, and <b className="text-ink">count</b> the storage shelf when asked. What you take from storage is counted for you.</p>
          {kitchens.map(([kid, kname]) => (
            <section key={kid} className="card mb-4 overflow-hidden">
              <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">{kname}</h2>
              <ul className="divide-y divide-line">
                {items.filter((i) => i.kitchenId === kid).map((i) => (
                  <li key={i.id} className="flex items-center gap-2 px-4 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{i.name}</p>
                      <p className="text-xs text-muted">{i.category} · {i.unit}</p>
                    </div>
                    {(isStorage(kname) ? (["waste", "count"] as const) : (["waste"] as const)).map((k) => (
                      <SupplyMoveDialog key={k} kind={k} item={i} accounts={[]} today={today} compact staff />
                    ))}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}

      {mine.length > 0 && (
        <section className="card overflow-hidden">
          <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">My recent entries</h2>
          <ul className="divide-y divide-line">
            {mine.map((m) => (
              <li key={m.id} className="flex items-center gap-3 px-4 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm"><b>{KIND[m.kind] ?? m.kind}</b> {qtyUnit(m.qty, m.unit)} · {m.itemName}</p>
                  <p className="truncate text-xs text-muted">{dayLabel(m.date, true)}{m.reason ? ` · ${m.reason}` : ""}{m.note ? ` · ${m.note}` : ""}</p>
                </div>
                {m.createdAt.slice(0, 10) === utcToday && <StaffUndoMove id={m.id} />}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
