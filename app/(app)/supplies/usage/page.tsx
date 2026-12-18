import Link from "next/link";
import { getWorkspace } from "@/lib/workspace";
import { computeItem, fmtQty, loadSupplies, qtyUnit, weeklySeries } from "@/lib/supplies";
import { formatMoney } from "@/lib/money";
import { PageHeader, Empty } from "@/components/page-header";

export const metadata = { title: "Supply usage" };

const WEEKS = 8;
// "Too much" = this week is this many times the item's normal week (average of the 4 weeks before).
const HIGH = 1.5;
const WATCH = 1.2;

type Row = {
  id: string; name: string; kitchenName: string; category: string; unit: string; currency: string;
  weeks: number[];      // consumption per week, oldest first (used + wasted + missing)
  thisWeek: number; normal: number; ratio: number | null; unitCost: number;
};

export default async function SupplyUsagePage({ searchParams }: { searchParams: Promise<{ k?: string }> }) {
  const ws = await getWorkspace();
  const sp = await searchParams;
  const { kitchens, items, moves } = await loadSupplies(ws.company.id);
  const cur = ws.company.defaultCurrency;
  const kitchenId = kitchens.some((k) => k.id === sp.k) ? sp.k : undefined;

  const byItem = new Map<string, typeof moves>();
  for (const m of moves) (byItem.get(m.itemId) ?? byItem.set(m.itemId, []).get(m.itemId)!).push(m);

  const rows: Row[] = items
    .filter((i) => !i.archived && (!kitchenId || i.kitchenId === kitchenId))
    .map((i) => {
      const s = computeItem(i, byItem.get(i.id) ?? [], ws.today, cur);
      const weeks = weeklySeries(s.moves, s.lossById, ws.today, WEEKS).map((w) => w.use + w.waste + w.loss);
      const thisWeek = weeks[WEEKS - 1];
      const before = weeks.slice(WEEKS - 5, WEEKS - 1);
      const active = before.filter((w) => w > 0);
      const normal = active.length >= 2 ? before.reduce((a, b) => a + b, 0) / before.length : 0;
      return {
        id: i.id, name: i.name, kitchenName: i.kitchenName, category: i.category, unit: i.unit, currency: s.currency,
        weeks, thisWeek, normal, ratio: normal > 0 ? thisWeek / normal : null, unitCost: s.avgUnitCost,
      };
    })
    .filter((r) => r.weeks.some((w) => w > 0));

  // Money value of what was consumed, so different units can be added up.
  const costOf = (r: Row, qty: number) => Math.round(qty * r.unitCost);
  const weekTotals = Array.from({ length: WEEKS }, (_, w) => rows.reduce((a, r) => a + costOf(r, r.weeks[w]), 0));
  const thisWeekCost = weekTotals[WEEKS - 1];
  const normalCost = weekTotals.slice(WEEKS - 5, WEEKS - 1).reduce((a, b) => a + b, 0) / 4;
  const maxWeek = Math.max(1, ...weekTotals);

  const tooMuch = rows.filter((r) => r.ratio != null && r.ratio >= HIGH && r.thisWeek - r.normal >= 1)
    .sort((a, b) => (b.ratio ?? 0) - (a.ratio ?? 0));
  const watch = rows.filter((r) => r.ratio != null && r.ratio >= WATCH && !tooMuch.includes(r));
  const sorted = [...rows].sort((a, b) => costOf(b, b.thisWeek) - costOf(a, a.thisWeek) || b.thisWeek - a.thisWeek);

  const byCat = new Map<string, { now: number; normal: number }>();
  for (const r of rows) {
    const c = byCat.get(r.category) ?? { now: 0, normal: 0 };
    c.now += costOf(r, r.thisWeek); c.normal += costOf(r, r.normal);
    byCat.set(r.category, c);
  }
  const cats = [...byCat].filter(([, v]) => v.now || v.normal).sort((a, b) => b[1].now - a[1].now);
  const maxCat = Math.max(1, ...cats.map(([, v]) => Math.max(v.now, v.normal)));
  const qs = (k?: string) => (k ? `?k=${k}` : "");
  const pct = (a: number, b: number) => `${a >= b ? "+" : "−"}${Math.abs(Math.round((a / b - 1) * 100))}%`;

  return (
    <>
      <Link href="/supplies" className="mb-4 inline-block text-sm text-muted hover:text-ink">← Supplies</Link>
      <PageHeader title="Usage" subtitle="How much each kitchen uses, week by week, and where it's more than normal." />

      {kitchens.length > 1 && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Link href="/supplies/usage" className={`chip px-3 py-1.5 ${!kitchenId ? "bg-brand text-brand-ink" : "bg-surface text-muted border border-line"}`}>All kitchens</Link>
          {kitchens.map((k) => (
            <Link key={k.id} href={`/supplies/usage${qs(k.id)}`} className={`chip px-3 py-1.5 ${kitchenId === k.id ? "bg-brand text-brand-ink" : "bg-surface text-muted border border-line"}`}>{k.name}</Link>
          ))}
        </div>
      )}

      {rows.length === 0 ? (
        <Empty title="No usage recorded yet" text="When staff log what they use, waste or count, this page shows how much goes out each week and warns you when it's too much." />
      ) : (
        <>
          {tooMuch.length > 0 ? (
            <section className="mb-4 rounded-2xl border border-neg/30 bg-neg/10 p-5">
              <h2 className="font-semibold text-neg">⚠️ Using too much this week · {tooMuch.length} {tooMuch.length === 1 ? "item" : "items"}</h2>
              <ul className="mt-3 grid gap-2 md:grid-cols-2">
                {tooMuch.map((r) => (
                  <li key={r.id}>
                    <Link href={`/supplies/${r.id}`} className="block rounded-xl bg-surface px-3 py-2.5 text-sm">
                      <b>{r.name}</b> <span className="text-xs text-muted">· {r.kitchenName}</span><br />
                      <span className="text-neg">{qtyUnit(r.thisWeek, r.unit)} this week</span>
                      <span className="text-muted">, normal is ~{qtyUnit(r.normal, r.unit)} ({pct(r.thisWeek, r.normal)})</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted">Ask the kitchen why: more guests, spills, wrong dosing, or items leaving the kitchen.</p>
            </section>
          ) : (
            <section className="mb-4 rounded-2xl border border-pos/30 bg-pos/10 px-5 py-4 text-sm">
              <b className="text-pos">✓ No item is above its normal use this week.</b>
            </section>
          )}

          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label="Used this week" value={formatMoney(thisWeekCost, cur)} sub="used + wasted + missing, at average cost" />
            <Kpi label="Normal week" value={formatMoney(Math.round(normalCost), cur)} sub="average of the 4 weeks before" />
            <Kpi label="vs normal" value={normalCost ? pct(thisWeekCost, normalCost) : "—"} sub={normalCost ? (thisWeekCost > normalCost ? "more than usual" : "less than usual") : "not enough history yet"}
              tone={normalCost && thisWeekCost > normalCost * WATCH ? "text-neg" : normalCost ? "text-pos" : undefined} />
            <Kpi label="Items above normal" value={String(tooMuch.length + watch.length)} sub={`${tooMuch.length} far above, ${watch.length} slightly above`}
              tone={tooMuch.length ? "text-neg" : watch.length ? "text-warn" : "text-pos"} />
          </section>

          <div className="mt-4 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
            <section className="card p-5">
              <h2 className="mb-3 font-semibold">Usage per week</h2>
              <div className="flex h-40 items-end gap-2">
                {weekTotals.map((v, i) => (
                  <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={formatMoney(v, cur)}>
                    <span className="num text-[10px] text-faint">{v ? formatMoney(v, cur).replace(/\.00$/, "") : ""}</span>
                    <div className={`w-full max-w-10 rounded-md ${i === WEEKS - 1 ? (normalCost && v > normalCost * WATCH ? "bg-neg" : "bg-brand") : "bg-faint/60"}`} style={{ height: `${(v / maxWeek) * 100}%` }} />
                  </div>
                ))}
              </div>
              <div className="mt-1 flex gap-2 text-[10px] text-faint">
                {weekTotals.map((_, i) => <span key={i} className="flex-1 text-center">{i === WEEKS - 1 ? "This wk" : `${WEEKS - 1 - i}w ago`}</span>)}
              </div>
            </section>

            <section className="card p-5">
              <h2 className="mb-3 font-semibold">By category · this week vs normal</h2>
              {cats.length === 0 ? <p className="text-sm text-muted">Add prices to purchases to compare categories.</p> : (
                <ul className="space-y-3">
                  {cats.map(([c, v]) => (
                    <li key={c}>
                      <div className="mb-1 flex justify-between text-sm">
                        <span>{c}</span>
                        <span className={`num font-medium ${v.normal && v.now > v.normal * HIGH ? "text-neg" : ""}`}>{formatMoney(v.now, cur)}</span>
                      </div>
                      <div className="relative h-1.5 overflow-hidden rounded-full bg-surface-2">
                        <div className={`h-full rounded-full ${v.normal && v.now > v.normal * HIGH ? "bg-neg" : "bg-brand"}`} style={{ width: `${(v.now / maxCat) * 100}%` }} />
                        {v.normal > 0 && <div className="absolute inset-y-0 w-0.5 bg-ink/60" style={{ left: `${(v.normal / maxCat) * 100}%` }} title="Normal week" />}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-xs text-faint">The thin line marks a normal week.</p>
            </section>
          </div>

          <section className="card mt-4 overflow-hidden">
            <div className="hidden grid-cols-[2fr_1fr_1fr_1fr_8rem] gap-3 border-b border-line px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-faint md:grid">
              <span>Item</span><span className="text-right">This week</span><span className="text-right">Normal</span><span className="text-right">Change</span><span className="text-right">8 weeks</span>
            </div>
            <ul className="divide-y divide-line">
              {sorted.map((r) => {
                const level = r.ratio == null ? "" : r.ratio >= HIGH ? "text-neg" : r.ratio >= WATCH ? "text-warn" : "text-pos";
                const max = Math.max(1, ...r.weeks);
                return (
                  <li key={r.id}>
                    <Link href={`/supplies/${r.id}`} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-surface-2/60 md:grid-cols-[2fr_1fr_1fr_1fr_8rem]">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{r.name}</span>
                        <span className="block truncate text-xs text-muted">{r.category}{!kitchenId ? ` · ${r.kitchenName}` : ""}</span>
                      </span>
                      <span className="num text-right text-sm font-semibold">{qtyUnit(r.thisWeek, r.unit)}</span>
                      <span className="num hidden text-right text-sm text-muted md:block">{r.normal ? fmtQty(r.normal) : "—"}</span>
                      <span className={`num hidden text-right text-sm font-medium md:block ${level}`}>{r.normal ? pct(r.thisWeek, r.normal) : "new"}</span>
                      <span className="col-span-2 flex h-6 items-end justify-end gap-0.5 md:col-span-1" aria-hidden>
                        {r.weeks.map((w, i) => (
                          <i key={i} className={`w-2 rounded-sm ${i === WEEKS - 1 ? (r.ratio != null && r.ratio >= HIGH ? "bg-neg" : "bg-brand") : "bg-faint/60"}`} style={{ height: `${Math.max(8, (w / max) * 100)}%`, opacity: w ? 1 : 0.3 }} />
                        ))}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
          <p className="mt-3 text-xs text-faint">Normal = average of the 4 weeks before this one. ⚠️ shows when an item is at least 50% above normal. Missing stock found at a count counts as used.</p>
        </>
      )}
    </>
  );
}

function Kpi({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: string }) {
  return (
    <div className="card p-4 sm:p-5">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className={`num mt-1.5 truncate text-lg font-bold tracking-tight sm:text-2xl ${tone ?? ""}`}>{value}</p>
      <p className="mt-1 truncate text-xs text-muted">{sub}</p>
    </div>
  );
}
