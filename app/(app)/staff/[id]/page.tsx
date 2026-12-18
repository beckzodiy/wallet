import Link from "next/link";
import { notFound } from "next/navigation";
import { getWorkspace } from "@/lib/workspace";
import { all, first } from "@/lib/db";
import { getAccounts } from "@/lib/finance";
import { formatMoney } from "@/lib/money";
import { dayLabel } from "@/lib/dates";
import { DeleteStaffEntry, StaffDialog, StaffEntryDialog } from "@/components/forms";
import { PortalAccess, StaffKitchenAccess } from "@/components/portal-access";
import { AdminAccess } from "@/components/admin-access";
import { canManage } from "@/lib/admins";

type Entry = { id: string; type: "give" | "return"; amountMinor: number; currency: string; date: string; note: string; accountName: string | null };

export default async function StaffDetail({ params }: { params: Promise<{ id: string }> }) {
  const ws = await getWorkspace();
  const { id } = await params;
  const staff = await first<{ id: string; name: string; role: string; phone: string; note: string }>(
    `SELECT id, name, role, phone, note FROM "Staff" WHERE id = ? AND companyId = ?`, id, ws.company.id);
  if (!staff) notFound();
  const [entries, accounts, login, kitchens, assigned, adminRow] = await Promise.all([
    all<Entry>(
      `SELECT x.id, x.type, x.amountMinor, x.currency, x.date, x.note, a.name AS accountName
       FROM "StaffTransaction" x LEFT JOIN "Account" a ON a.id = x.accountId
       WHERE x.staffId = ? AND x.companyId = ? ORDER BY x.date DESC, x.createdAt DESC`, id, ws.company.id),
    getAccounts(ws.company.id, false),
    first<{ username: string }>(`SELECT username FROM "StaffLogin" WHERE staffId = ?`, id),
    all<{ id: string; name: string }>(`SELECT id, name FROM "SupplyKitchen" WHERE companyId = ? ORDER BY name`, ws.company.id),
    all<{ kitchenId: string }>(`SELECT kitchenId FROM "StaffKitchen" WHERE staffId = ?`, id),
    first<{ staffId: string }>(`SELECT staffId FROM "StaffAdmin" WHERE staffId = ? AND companyId = ?`, id, ws.company.id),
  ]);

  const byCur = new Map<string, { given: number; returned: number }>();
  for (const e of entries) {
    const t = byCur.get(e.currency) ?? { given: 0, returned: 0 };
    if (e.type === "give") t.given += e.amountMinor; else t.returned += e.amountMinor;
    byCur.set(e.currency, t);
  }
  if (byCur.size === 0) byCur.set(ws.company.defaultCurrency, { given: 0, returned: 0 });

  // Running balance (oldest → newest), shown next to each row.
  const running = new Map<string, number>();
  const runBal = new Map<string, number>();
  for (const e of [...entries].reverse()) {
    const v = (running.get(e.currency) ?? 0) + (e.type === "give" ? e.amountMinor : -e.amountMinor);
    running.set(e.currency, v);
    runBal.set(e.id, v);
  }
  const accOpts = accounts.map((a) => ({ id: a.id, name: a.name, currency: a.currency }));
  const hasBalance = [...byCur.values()].some((t) => t.given !== t.returned);

  return (
    <>
      <Link href="/staff" className="mb-4 inline-block text-sm text-muted hover:text-ink">← Staff ledger</Link>

      <div className="card mb-4 flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-center gap-4">
          <div className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-surface-2 text-xl font-bold">{staff.name.charAt(0).toUpperCase()}</div>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold">{staff.name} <span className="chip ml-1 bg-surface-2 align-middle text-muted">{staff.role || "Staff"}</span></h1>
            {staff.phone && <a href={`tel:${staff.phone}`} className="text-sm text-muted hover:text-ink">{staff.phone}</a>}
            {staff.note && <p className="text-xs italic text-faint">“{staff.note}”</p>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <StaffEntryDialog staffId={staff.id} staffName={staff.name} type="give" accounts={accOpts} defaultCurrency={ws.company.defaultCurrency} today={ws.today} />
          <StaffEntryDialog staffId={staff.id} staffName={staff.name} type="return" accounts={accOpts} defaultCurrency={ws.company.defaultCurrency} today={ws.today} />
          <StaffDialog init={staff} hasBalance={hasBalance} />
        </div>
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {[...byCur].map(([cur, t]) => {
          const bal = t.given - t.returned;
          return [
            <div key={cur + "b"} className="card p-4">
              <p className="text-xs font-medium text-muted">{bal > 0 ? "Owes you" : bal < 0 ? "You owe them" : "Balance"}</p>
              <p className={`num mt-1 text-xl font-bold ${bal > 0 ? "text-warn" : bal < 0 ? "text-pos" : ""}`}>{formatMoney(Math.abs(bal), cur)}</p>
            </div>,
            <div key={cur + "g"} className="card p-4">
              <p className="text-xs font-medium text-muted">Total given</p>
              <p className="num mt-1 text-xl font-bold">{formatMoney(t.given, cur)}</p>
            </div>,
            <div key={cur + "r"} className="card p-4">
              <p className="text-xs font-medium text-muted">Total returned</p>
              <p className="num mt-1 text-xl font-bold">{formatMoney(t.returned, cur)}</p>
            </div>,
          ];
        })}
      </div>

      <PortalAccess staffId={staff.id} staffName={staff.name} username={login?.username ?? null} />
      {canManage(ws.role) && <AdminAccess staffId={staff.id} staffName={staff.name} username={login?.username ?? null} isAdmin={!!adminRow} />}
      {login && <StaffKitchenAccess staffId={staff.id} staffName={staff.name} kitchens={kitchens} assigned={assigned.map((a) => a.kitchenId)} />}

      <div className="card overflow-hidden">
        <h2 className="border-b border-line px-5 py-3.5 text-sm font-semibold">History <span className="text-faint">({entries.length})</span></h2>
        {entries.length === 0 ? <p className="px-5 py-10 text-center text-sm text-muted">No entries yet.</p> : (
          <ul className="divide-y divide-line">
            {entries.map((e) => (
              <li key={e.id} className="flex items-center gap-3 px-4 py-3">
                <div className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ${e.type === "give" ? "bg-warn/15 text-warn" : "bg-pos/15 text-pos"}`}>
                  {e.type === "give" ? "↑" : "↓"}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{e.note || (e.type === "give" ? "Given" : "Returned")}</p>
                  <p className="truncate text-xs text-muted">{dayLabel(e.date, true)} · {e.accountName ?? "ledger only"}</p>
                </div>
                <div className="text-right">
                  <p className={`num text-sm font-semibold ${e.type === "give" ? "text-warn" : "text-pos"}`}>
                    {e.type === "give" ? "+" : "−"}{formatMoney(e.amountMinor, e.currency)}
                  </p>
                  <p className="num text-[11px] text-faint">bal {formatMoney(runBal.get(e.id) ?? 0, e.currency)}</p>
                </div>
                <DeleteStaffEntry id={e.id} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
