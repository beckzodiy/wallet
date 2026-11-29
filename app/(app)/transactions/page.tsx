import Link from "next/link";
import { getWorkspace } from "@/lib/workspace";
import { getAccounts, getCategories, getTransactions, STAFF_PAYEE_PREFIX, type TxFilter } from "@/lib/finance";
import { formatMoney, fromMinor } from "@/lib/money";
import { addMonths, dayLabel, monthLabel } from "@/lib/dates";
import { PageHeader, Empty } from "@/components/page-header";
import { AddTransactionButton, EditTransactionButton } from "@/components/tx-form";

export const metadata = { title: "Transactions" };
const PAGE = 50;

type SP = Promise<Record<string, string | undefined>>;

export default async function TransactionsPage({ searchParams }: { searchParams: SP }) {
  const ws = await getWorkspace();
  const sp = await searchParams;
  const page = Math.max(1, parseInt(sp.page ?? "1") || 1);
  const filter: TxFilter = { type: sp.type, account: sp.account, category: sp.category, month: sp.month, q: sp.q?.trim() || undefined };

  const [{ rows, totals, count }, accounts, categories] = await Promise.all([
    getTransactions(ws.company.id, filter, page, PAGE),
    getAccounts(ws.company.id),
    getCategories(ws.company.id),
  ]);
  const activeAccounts = accounts.filter((a) => !a.archived).map((a) => ({ id: a.id, name: a.name, currency: a.currency }));
  const allAccounts = accounts.map((a) => ({ id: a.id, name: a.name, currency: a.currency }));
  const cats = categories.map((c) => ({ id: c.id, name: c.name, kind: c.kind }));
  const pages = Math.max(1, Math.ceil(count / PAGE));
  const thisMonth = ws.today.slice(0, 7);
  const months = Array.from({ length: 12 }, (_, i) => addMonths(thisMonth, -i));
  const filtered = Object.entries(filter).some(([, v]) => v && v !== "all");

  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...sp, ...patch })) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `?${s}` : "";
  };

  return (
    <>
      <PageHeader title="Transactions" subtitle={`${count} ${filtered ? "matching" : "total"}`}>
        <AddTransactionButton accounts={activeAccounts} categories={cats} today={ws.today} />
      </PageHeader>

      <form className="card mb-4 grid grid-cols-2 gap-2 p-3 sm:grid-cols-3 lg:grid-cols-[1.4fr_repeat(4,1fr)_auto]">
        <input name="q" defaultValue={sp.q} placeholder="Search payee or note…" className="input col-span-2 sm:col-span-3 lg:col-span-1" />
        <select name="type" defaultValue={sp.type ?? ""} className="input">
          <option value="">All types</option><option value="income">Income</option><option value="expense">Expense</option>
        </select>
        <select name="account" defaultValue={sp.account ?? ""} className="input">
          <option value="">All accounts</option>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} · {a.currency}</option>)}
        </select>
        <select name="category" defaultValue={sp.category ?? ""} className="input">
          <option value="">All categories</option>
          <option value="staff">Staff payments</option>
          <option value="none">Uncategorized</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select name="month" defaultValue={sp.month ?? ""} className="input">
          <option value="">All time</option>
          {months.map((m) => <option key={m} value={m}>{monthLabel(m, "long")}</option>)}
        </select>
        <div className="col-span-2 flex gap-2 sm:col-span-1">
          <button className="btn-primary flex-1">Filter</button>
          {filtered && <Link href="/transactions" className="btn-ghost">Clear</Link>}
        </div>
      </form>

      {totals.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-x-6 gap-y-1 px-1 text-sm">
          {totals.map((t) => (
            <span key={t.currency} className="num text-muted">
              <span className="text-pos">+{formatMoney(t.income, t.currency)}</span>
              {"  "}<span className="text-neg">−{formatMoney(t.expense, t.currency)}</span>
              {"  "}= <span className="font-semibold text-ink">{formatMoney(t.income - t.expense, t.currency)}</span>
            </span>
          ))}
        </div>
      )}

      {rows.length === 0 ? (
        <Empty title="No transactions found" text={filtered ? "Try changing the filters." : "Add your first income or expense."} />
      ) : (
        <div className="card overflow-hidden">
          <ul className="divide-y divide-line">
            {rows.map((t) => {
              const isStaff = !t.categoryId && t.payee.startsWith(STAFF_PAYEE_PREFIX);
              const color = t.categoryColor ?? (isStaff ? "#fb7185" : t.accountColor);
              return (
                <li key={t.id} className="group flex items-center gap-3 px-4 py-3 hover:bg-surface-2/60">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-bold" style={{ background: color + "22", color }}>
                    {t.type === "income" ? "↓" : "↑"}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{t.payee || t.categoryName || (t.type === "income" ? "Income" : "Expense")}</p>
                    <p className="truncate text-xs text-muted">
                      {dayLabel(t.date, true)} · {t.accountName}
                      {t.categoryName ? ` · ${t.categoryName}` : isStaff ? " · Staff ledger" : ""}
                      {t.note && !t.note.startsWith("Staff ") ? ` · ${t.note}` : ""}
                    </p>
                  </div>
                  <p className={`num shrink-0 text-sm font-semibold ${t.type === "income" ? "text-pos" : "text-ink"}`}>
                    {t.type === "income" ? "+" : "−"}{formatMoney(t.amountMinor, t.currency)}
                  </p>
                  <div className="w-8 shrink-0">
                    {isStaff ? (
                      <span className="block p-1.5 text-faint" title="Created from the staff ledger. Edit it on the Staff page.">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
                      </span>
                    ) : (
                      <EditTransactionButton accounts={allAccounts} categories={cats} today={ws.today}
                        init={{ id: t.id, type: t.type, amount: String(fromMinor(t.amountMinor, t.currency)), date: t.date.slice(0, 10), accountId: t.accountId, categoryId: t.categoryId, payee: t.payee, note: t.note }} />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {pages > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm">
          <span className="text-muted">Page {page} of {pages}</span>
          <div className="flex gap-2">
            {page > 1 && <Link className="btn-ghost" href={`/transactions${qs({ page: String(page - 1) })}`}>← Newer</Link>}
            {page < pages && <Link className="btn-ghost" href={`/transactions${qs({ page: String(page + 1) })}`}>Older →</Link>}
          </div>
        </div>
      )}
    </>
  );
}
