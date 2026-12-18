import Link from "next/link";
import { Odometer } from "@/components/odometer";
import { getWorkspace } from "@/lib/workspace";
import { adminStaffIds } from "@/lib/admins";
import { getStaffSummary } from "@/lib/finance";
import { all } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { dayLabel } from "@/lib/dates";
import { PageHeader, Empty } from "@/components/page-header";
import { StaffDialog } from "@/components/forms";

export const metadata = { title: "Staff" };

export default async function StaffPage() {
  const ws = await getWorkspace();
  const [rows, logins, admins] = await Promise.all([
    getStaffSummary(ws.company.id),
    all<{ staffId: string }>(`SELECT l.staffId FROM "StaffLogin" l JOIN "Staff" s ON s.id = l.staffId WHERE s.companyId = ?`, ws.company.id),
    adminStaffIds(ws.company.id),
  ]);
  const hasLogin = new Set(logins.map((l) => l.staffId));

  // Collapse per-currency rows into one entry per person.
  const people = new Map<string, { id: string; name: string; role: string; phone: string; lastDate: string | null; entries: number; balances: { currency: string; bal: number }[] }>();
  const owed = new Map<string, number>();
  const weOwe = new Map<string, number>();
  const add = (m: Map<string, number>, c: string, v: number) => m.set(c, (m.get(c) ?? 0) + v);
  for (const r of rows) {
    const p = people.get(r.id) ?? { id: r.id, name: r.name, role: r.role, phone: r.phone, lastDate: null, entries: 0, balances: [] };
    p.entries += r.entries;
    if (r.lastDate && (!p.lastDate || r.lastDate > p.lastDate)) p.lastDate = r.lastDate;
    if (r.currency) {
      const bal = r.given - r.returned;
      p.balances.push({ currency: r.currency, bal });
      if (bal > 0) add(owed, r.currency, bal);
      if (bal < 0) add(weOwe, r.currency, -bal);
    }
    people.set(r.id, p);
  }
  // Net = what staff owe the company minus what the company owes staff.
  const net = new Map<string, number>();
  for (const c of new Set([...owed.keys(), ...weOwe.keys()])) net.set(c, (owed.get(c) ?? 0) - (weOwe.get(c) ?? 0));
  const list = [...people.values()].sort((a, b) =>
    Math.max(0, ...b.balances.map((x) => Math.abs(x.bal))) - Math.max(0, ...a.balances.map((x) => Math.abs(x.bal))));

  return (
    <>
      <PageHeader title="Staff Ledger & Advances" subtitle="Track money given to staff and repayments, without complex payroll">
        <StaffDialog />
      </PageHeader>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Total owed by staff" tone="text-warn" values={owed} hint="Money staff must return" />
        <Stat label="Company owes staff" tone="text-pos" values={weOwe} hint="Staff paid from own pocket" />
        <div className="col-span-2 lg:col-span-1">
          <Stat label="Net owed by staff" tone="text-ink" values={net} hint="Owed by staff − company owes staff" />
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
                    <p className="truncate font-medium">{p.name} <span className="chip ml-1 bg-surface-2 text-muted">{p.role}</span>{admins.has(p.id) ? <span className="chip ml-1 bg-brand text-brand-ink">admin</span> : hasLogin.has(p.id) && <span className="chip ml-1 bg-brand/15 text-brand">portal</span>}</p>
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

function Stat({ label, values, tone, hint }: { label: string; values: Map<string, number>; tone: string; hint: string }) {
  const entries = [...values].filter(([, v]) => v !== 0);
  return (
    <div className="rise card p-4 sm:p-5">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</p>
      <div className={`num mt-2 text-xl font-bold tracking-tight sm:text-2xl ${tone}`}>
        {entries.length ? entries.map(([c, v]) => <p key={c}>{formatMoney(v, c)}</p>) : <p className="text-faint">—</p>}
      </div>
      <p className="mt-1 text-xs text-faint">{hint}</p>
    </div>
  );
}
