import Link from "next/link";
import { getWorkspace } from "@/lib/workspace";
import { getStaffSummary } from "@/lib/finance";
import { formatMoney } from "@/lib/money";
import { dayLabel } from "@/lib/dates";
import { PageHeader, Empty } from "@/components/page-header";
import { StaffDialog } from "@/components/forms";

export const metadata = { title: "Staff" };

export default async function StaffPage() {
  const ws = await getWorkspace();
  const rows = await getStaffSummary(ws.company.id);

  // Collapse per-currency rows into one entry per person.
  const people = new Map<string, { id: string; name: string; role: string; phone: string; lastDate: string | null; entries: number; balances: { currency: string; bal: number }[] }>();
  const owed = new Map<string, number>();
  for (const r of rows) {
    const p = people.get(r.id) ?? { id: r.id, name: r.name, role: r.role, phone: r.phone, lastDate: null, entries: 0, balances: [] };
    p.entries += r.entries;
    if (r.lastDate && (!p.lastDate || r.lastDate > p.lastDate)) p.lastDate = r.lastDate;
    if (r.currency) {
      const bal = r.given - r.returned;
      p.balances.push({ currency: r.currency, bal });
      if (bal > 0) owed.set(r.currency, (owed.get(r.currency) ?? 0) + bal);
    }
    people.set(r.id, p);
  }
  const list = [...people.values()].sort((a, b) =>
    Math.max(0, ...b.balances.map((x) => Math.abs(x.bal))) - Math.max(0, ...a.balances.map((x) => Math.abs(x.bal))));

  return (
    <>
      <PageHeader title="Staff ledger" subtitle="Advances, salaries and money given for purchases">
        <StaffDialog />
      </PageHeader>

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="card p-4">
          <p className="text-xs font-medium text-muted">Staff owe you</p>
          <p className="num mt-1 text-xl font-bold text-warn">{[...owed].map(([c, v]) => formatMoney(v, c)).join(" · ") || "—"}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs font-medium text-muted">People</p>
          <p className="num mt-1 text-xl font-bold">{people.size}</p>
        </div>
      </div>

      {list.length === 0 ? <Empty title="No staff yet" text="Add people you give advances or salaries to." /> : (
        <div className="card overflow-hidden">
          <ul className="divide-y divide-line">
            {list.map((p) => (
              <li key={p.id}>
                <Link href={`/staff/${p.id}`} className="flex items-center gap-3 px-4 py-3.5 hover:bg-surface-2/60">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-2 font-semibold">{p.name.charAt(0).toUpperCase()}</div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{p.name} <span className="chip ml-1 bg-surface-2 text-muted">{p.role}</span></p>
                    <p className="truncate text-xs text-muted">{p.entries} entries{p.lastDate ? ` · last ${dayLabel(p.lastDate, true)}` : ""}</p>
                  </div>
                  <div className="text-right">
                    {p.balances.filter((b) => b.bal !== 0).map((b) => (
                      <p key={b.currency} className={`num text-sm font-semibold ${b.bal > 0 ? "text-warn" : "text-pos"}`}>{formatMoney(b.bal, b.currency)}</p>
                    ))}
                    {p.balances.every((b) => b.bal === 0) && <p className="text-sm text-faint">Settled</p>}
                    {p.balances.some((b) => b.bal !== 0) && <p className="text-[11px] text-faint">{p.balances.some((b) => b.bal > 0) ? "owes you" : "you owe"}</p>}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
