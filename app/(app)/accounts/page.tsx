import Link from "next/link";
import { getWorkspace } from "@/lib/workspace";
import { getAccounts } from "@/lib/finance";
import { formatMoney, fromMinor } from "@/lib/money";
import { convert, getRates } from "@/lib/rates";
import { PageHeader, Empty } from "@/components/page-header";
import { AccountDialog } from "@/components/forms";

export const metadata = { title: "Accounts" };

export default async function AccountsPage() {
  const ws = await getWorkspace();
  const accounts = await getAccounts(ws.company.id);
  const active = accounts.filter((a) => !a.archived);
  const archived = accounts.filter((a) => a.archived);
  const totals = new Map<string, number>();
  for (const a of active) totals.set(a.currency, (totals.get(a.currency) ?? 0) + a.balance);
  const base = ws.company.defaultCurrency;
  const { rates } = await getRates(ws.company.id, base);
  let combined: number | null = 0;
  for (const [c, v] of totals) { const x = convert(v, c, base, base, rates); combined = combined === null || x === null ? null : combined + x; }
  const parts = [...totals].map(([c, v]) => formatMoney(v, c));
  if (totals.size > 1 && combined !== null) parts.push(`≈ ${formatMoney(combined, base)} total`);

  const Card = ({ a }: { a: (typeof accounts)[number] }) => (
    <div className={`card flex items-center gap-4 p-4 ${a.archived ? "opacity-60" : ""}`}>
      <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-base font-bold text-white" style={{ background: a.color }}>
        {a.name.charAt(0).toUpperCase()}
      </div>
      <div className="min-w-0 flex-1">
        <Link href={`/transactions?account=${a.id}`} className="block truncate font-semibold hover:underline">{a.name}</Link>
        <p className="text-xs capitalize text-muted">{a.type} · {a.txCount} transactions{a.archived ? " · archived" : ""}</p>
      </div>
      <div className="text-right">
        <p className={`num font-bold ${a.balance < 0 ? "text-neg" : ""}`}>{formatMoney(a.balance, a.currency)}</p>
        <p className="text-xs text-faint">{a.currency}</p>
      </div>
      <AccountDialog defaultCurrency={ws.company.defaultCurrency}
        init={{ id: a.id, name: a.name, type: a.type, currency: a.currency, color: a.color, opening: String(fromMinor(a.openingBalance, a.currency)), archived: !!a.archived, txCount: a.txCount }} />
    </div>
  );

  return (
    <>
      <PageHeader title="Accounts" subtitle={parts.join("  ·  ") || "Cash boxes, bank accounts and cards"}>
        <AccountDialog defaultCurrency={ws.company.defaultCurrency} />
      </PageHeader>
      {active.length === 0 ? <Empty title="No accounts yet" text="Add a cash box or bank account to start recording money." /> : (
        <div className="grid gap-3 md:grid-cols-2">{active.map((a) => <Card key={a.id} a={a} />)}</div>
      )}
      {archived.length > 0 && (
        <>
          <h2 className="mb-3 mt-8 text-sm font-semibold text-muted">Archived</h2>
          <div className="grid gap-3 md:grid-cols-2">{archived.map((a) => <Card key={a.id} a={a} />)}</div>
        </>
      )}
    </>
  );
}
