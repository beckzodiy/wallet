import Link from "next/link";
import { getWorkspace } from "@/lib/workspace";
import {
  getAccounts, getCategories, getCategoryBreakdown, getMonthlyTotals, getRecentTransactions, getStaffSummary, STAFF_PAYEE_PREFIX,
} from "@/lib/finance";
import { formatMoney } from "@/lib/money";
import { addMonths, dayLabel, monthLabel } from "@/lib/dates";
import { PageHeader } from "@/components/page-header";
import { AddTransactionButton } from "@/components/tx-form";
import { Odometer } from "@/components/odometer";
import { convert, getRates } from "@/lib/rates";

export const metadata = { title: "Dashboard" };

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ cur?: string }> }) {
  const ws = await getWorkspace();
  const sp = await searchParams;
  const month = ws.today.slice(0, 7);
  const prevMonth = addMonths(month, -1);
  const cid = ws.company.id;

  const [accounts, monthly, breakdown, recent, staff, categories] = await Promise.all([
    getAccounts(cid, false),
    getMonthlyTotals(cid, month, 6),
    getCategoryBreakdown(cid, month, "expense"),
    getRecentTransactions(cid, 8),
    getStaffSummary(cid),
    getCategories(cid),
  ]);
  const { rates } = await getRates(cid, ws.company.defaultCurrency);

  // Currencies in use. Amounts in different currencies are never added together.
  const currencies = [...new Set([...accounts.map((a) => a.currency), ...monthly.map((m) => m.currency)])];
  if (currencies.length === 0) currencies.push(ws.company.defaultCurrency);
  const cur = sp.cur && currencies.includes(sp.cur) ? sp.cur
    : currencies.includes(ws.company.defaultCurrency) ? ws.company.defaultCurrency : currencies[0];

  const months = Array.from({ length: 6 }, (_, i) => addMonths(month, i - 5));
  const series = months.map((m) => {
    const r = monthly.find((x) => x.month === m && x.currency === cur);
    return { month: m, income: r?.income ?? 0, expense: r?.expense ?? 0 };
  });
  const now = series[5];
  const prev = series[4];
  // All accounts in the shown currency, converted with the workspace's rates; accounts with no rate are left out.
  let totalBalance = 0, converted = 0;
  for (const a of accounts) {
    const v = convert(a.balance, a.currency, cur, ws.company.defaultCurrency, rates);
    if (v === null) continue;
    totalBalance += v;
    if (a.currency !== cur) converted++;
  }
  const spend = breakdown.filter((b) => b.currency === cur);
  const spendTotal = spend.reduce((s, b) => s + b.total, 0);

  const staffOpen = staff
    .filter((s) => s.currency === cur && s.given - s.returned !== 0)
    .map((s) => ({ ...s, balance: s.given - s.returned }))
    .sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance));
  const staffOwed = staffOpen.filter((s) => s.balance > 0).reduce((t, s) => t + s.balance, 0);

  const accOpts = accounts.map((a) => ({ id: a.id, name: a.name, currency: a.currency }));
  const catOpts = categories.map((c) => ({ id: c.id, name: c.name, kind: c.kind }));

  return (
    <>
      <PageHeader title="Dashboard" subtitle={`${ws.company.name} · ${monthLabel(month, "long")}`}>
        {currencies.length > 1 && (
          <div className="flex rounded-full bg-surface-2 p-0.5">
            {currencies.map((c) => (
              <Link key={c} href={`/dashboard?cur=${c}`}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${c === cur ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"}`}>{c}</Link>
            ))}
          </div>
        )}
        <AddTransactionButton accounts={accOpts} categories={catOpts} today={ws.today} label="Add" />
      </PageHeader>

      {/* KPIs */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi i={0} label="Total balance" value={formatMoney(totalBalance - staffOwed, cur)}
          hint={staffOwed > 0 ? `${formatMoney(totalBalance, cur)} in accounts − ${formatMoney(staffOwed, cur)} staff owe` : `${accounts.length} accounts${converted ? ` · ${converted} converted to ${cur}` : ""}`} strong />
        <Kpi i={1} label="Income this month" value={formatMoney(now.income, cur)} tone="pos" delta={delta(now.income, prev.income)} />
        <Kpi i={2} label="Expenses this month" value={formatMoney(now.expense, cur)} tone="neg" delta={delta(now.expense, prev.expense)} invert />
        <Kpi i={3} label="Net this month" value={formatMoney(now.income - now.expense, cur, { sign: true })}
          tone={now.income - now.expense >= 0 ? "pos" : "neg"} hint={`Last month ${formatMoney(prev.income - prev.expense, cur, { sign: true })}`} />
      </section>

      <section className="mt-4 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        {/* Cash flow chart */}
        <div className="rise card p-5" style={{ animationDelay: "280ms" }}>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold">Cash flow</h2>
            <div className="flex gap-4 text-xs text-muted">
              <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-pos" />Income</span>
              <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-neg" />Expenses</span>
            </div>
          </div>
          <BarChart series={series} cur={cur} />
        </div>

        {/* Spending by category */}
        <div className="rise card p-5" style={{ animationDelay: "340ms" }}>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold">Spending · {monthLabel(month)}</h2>
            <Link href={`/transactions?type=expense&month=${month}`} className="text-xs font-medium text-muted hover:text-ink">Details →</Link>
          </div>
          {spend.length === 0 ? <p className="py-10 text-center text-sm text-muted">No expenses this month.</p> : (
            <ul className="space-y-3">
              {spend.slice(0, 7).map((b) => (
                <li key={b.key}>
                  <Link href={`/transactions?type=expense&month=${month}&category=${b.key}`} className="block">
                    <div className="mb-1 flex justify-between text-sm">
                      <span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full" style={{ background: b.color }} />{b.name}</span>
                      <span className="num font-medium">{formatMoney(b.total, cur)}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
                      <div className="grow-right h-full rounded-full" style={{ width: `${Math.max(2, (b.total / spendTotal) * 100)}%`, background: b.color, animationDelay: "500ms" }} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="mt-4 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        {/* Recent */}
        <div className="rise card overflow-hidden" style={{ animationDelay: "400ms" }}>
          <div className="flex items-center justify-between px-5 pb-2 pt-5">
            <h2 className="font-semibold">Recent transactions</h2>
            <Link href="/transactions" className="text-xs font-medium text-muted hover:text-ink">View all →</Link>
          </div>
          {recent.length === 0 ? <p className="px-5 pb-8 pt-6 text-center text-sm text-muted">Nothing yet.</p> : (
            <ul className="divide-y divide-line">
              {recent.map((t) => {
                const isStaff = !t.categoryId && t.payee.startsWith(STAFF_PAYEE_PREFIX);
                const color = t.categoryColor ?? (isStaff ? "#fb7185" : t.accountColor);
                return (
                  <li key={t.id} className="flex items-center gap-3 px-5 py-3">
                    <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-bold" style={{ background: color + "22", color }}>
                      {t.type === "income" ? "↓" : "↑"}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{t.payee || t.categoryName || "—"}</p>
                      <p className="truncate text-xs text-muted">{dayLabel(t.date)} · {t.accountName}{t.categoryName ? ` · ${t.categoryName}` : ""}</p>
                    </div>
                    <p className={`num text-sm font-semibold ${t.type === "income" ? "text-pos" : ""}`}>
                      {t.type === "income" ? "+" : "−"}{formatMoney(t.amountMinor, t.currency)}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="rise space-y-4" style={{ animationDelay: "460ms" }}>
          {/* Accounts */}
          <div className="card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">Accounts</h2>
              <Link href="/accounts" className="text-xs font-medium text-muted hover:text-ink">Manage →</Link>
            </div>
            <ul className="space-y-2.5">
              {accounts.map((a) => (
                <li key={a.id} className="flex items-center gap-3">
                  <div className="grid h-8 w-8 place-items-center rounded-lg text-xs font-bold text-white" style={{ background: a.color }}>{a.name.charAt(0)}</div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{a.name}</p>
                    <p className="text-xs capitalize text-faint">{a.type}</p>
                  </div>
                  <p className={`num text-sm font-semibold ${a.balance < 0 ? "text-neg" : ""}`}>{formatMoney(a.balance, a.currency)}</p>
                </li>
              ))}
            </ul>
          </div>

          {/* Staff */}
          <div className="card p-5">
            <div className="mb-1 flex items-center justify-between">
              <h2 className="font-semibold">Staff advances</h2>
              <Link href="/staff" className="text-xs font-medium text-muted hover:text-ink">Ledger →</Link>
            </div>
            <p className="mb-3 text-xs text-muted">Staff owe you <span className="num font-semibold text-ink">{formatMoney(staffOwed, cur)}</span></p>
            {staffOpen.length === 0 ? <p className="text-sm text-muted">All settled.</p> : (
              <ul className="space-y-2">
                {staffOpen.slice(0, 5).map((s) => (
                  <li key={s.id}>
                    <Link href={`/staff/${s.id}`} className="flex items-center justify-between text-sm hover:underline">
                      <span className="truncate">{s.name}</span>
                      <span className={`num font-medium ${s.balance > 0 ? "text-warn" : "text-pos"}`}>{formatMoney(s.balance, cur)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>
    </>
  );
}

function delta(now: number, prev: number) {
  if (!prev) return null;
  return Math.round(((now - prev) / prev) * 100);
}

function Kpi({ i = 0, label, value, hint, tone, delta, invert, strong }: {
  i?: number; label: string; value: string; hint?: string; tone?: "pos" | "neg"; delta?: number | null; invert?: boolean; strong?: boolean;
}) {
  const good = delta == null ? null : invert ? delta <= 0 : delta >= 0;
  return (
    <div className={`rise card p-4 sm:p-5 ${strong ? "bg-gradient-to-br from-brand/10 to-transparent" : ""}`} style={{ animationDelay: `${i * 70}ms` }}>
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className={`num mt-1.5 truncate text-lg font-bold tracking-tight sm:text-2xl ${tone === "pos" ? "text-pos" : tone === "neg" ? "text-neg" : ""}`}><Odometer value={value} delay={120 + i * 70} /></p>
      {delta != null ? (
        <p className={`mt-1 text-xs font-medium ${good ? "text-pos" : "text-neg"}`}>{delta >= 0 ? "▲" : "▼"} {Math.abs(delta)}% vs last month</p>
      ) : hint ? <p className="mt-1 truncate text-xs text-faint">{hint}</p> : <p className="mt-1 text-xs text-faint">&nbsp;</p>}
    </div>
  );
}

function BarChart({ series, cur }: { series: { month: string; income: number; expense: number }[]; cur: string }) {
  const max = Math.max(1, ...series.flatMap((s) => [s.income, s.expense]));
  const W = 600, H = 220, pad = 28, gw = (W - pad) / series.length, bw = Math.min(26, gw / 3.2);
  const ticks = [0, 0.5, 1];
  return (
    <svg viewBox={`0 0 ${W} ${H + 24}`} className="h-auto w-full" role="img" aria-label="Income and expenses for the last six months">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad} x2={W} y1={H - t * (H - 10)} y2={H - t * (H - 10)} stroke="var(--line)" strokeDasharray={t ? "3 4" : undefined} />
          <text x={0} y={H - t * (H - 10) + 4} fontSize="10" fill="var(--faint)">{t ? formatMoney(max * t, cur, { compact: true }).replace(/^[A-Z]{3} /, "") : "0"}</text>
        </g>
      ))}
      {series.map((s, i) => {
        const x = pad + i * gw + gw / 2;
        const hi = (s.income / max) * (H - 10), he = (s.expense / max) * (H - 10);
        return (
          <g key={s.month}>
            <rect className="grow-up" style={{ animationDelay: `${400 + i * 70}ms` }} x={x - bw - 2} y={H - hi} width={bw} height={hi} rx="4" fill="var(--pos)">
              <title>{`${monthLabel(s.month)} income: ${formatMoney(s.income, cur)}`}</title>
            </rect>
            <rect className="grow-up" style={{ animationDelay: `${440 + i * 70}ms` }} x={x + 2} y={H - he} width={bw} height={he} rx="4" fill="var(--neg)" opacity=".85">
              <title>{`${monthLabel(s.month)} expenses: ${formatMoney(s.expense, cur)}`}</title>
            </rect>
            <text x={x} y={H + 17} fontSize="11" textAnchor="middle" fill="var(--muted)">{monthLabel(s.month)}</text>
          </g>
        );
      })}
    </svg>
  );
}
