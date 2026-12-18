import { Suspense } from "react";
import Link from "next/link";
import { getWorkspace } from "@/lib/workspace";
import { computeItem, loadSupplies, qtyUnit, weeklySeries } from "@/lib/supplies";
import { PageHeader, Empty } from "@/components/page-header";
import { UsageSkeleton } from "./skeleton";

export const metadata = { title: "Supply usage" };

const WEEKS = 8;
// "Too much" = this week is this many times the item's normal week (average of the 4 weeks before).
const HIGH = 1.5;
const WATCH = 1.2;

type Row = {
  id: string; name: string; kitchenName: string; category: string; unit: string;
  weeks: number[];      // consumption per week, oldest first (used + wasted + missing)
  avg: number;          // average week over the whole 8 weeks, to compare items with different units
  thisWeek: number; normal: number; ratio: number | null;
};

export default async function SupplyUsagePage({ searchParams }: { searchParams: Promise<{ k?: string }> }) {
  const sp = await searchParams;
  return (
    <>
      <Link href="/supplies" className="mb-4 inline-block text-sm text-muted hover:text-ink">← Supplies</Link>
      <PageHeader title="Usage" subtitle="How much each kitchen uses, week by week, and where it's more than normal." />
      {/* The header shows at once; the numbers stream in behind a skeleton. */}
      <Suspense key={sp.k ?? ""} fallback={<UsageSkeleton />}>
        <UsageBody k={sp.k} />
      </Suspense>
    </>
  );
}

async function UsageBody({ k }: { k?: string }) {
  const ws = await getWorkspace();
  const { kitchens, items, moves } = await loadSupplies(ws.company.id);
  const cur = ws.company.defaultCurrency;
  const kitchenId = kitchens.some((x) => x.id === k) ? k : undefined;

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
        id: i.id, name: i.name, kitchenName: i.kitchenName, category: i.category, unit: i.unit,
        weeks, avg: weeks.reduce((a, b) => a + b, 0) / WEEKS, thisWeek, normal, ratio: normal > 0 ? thisWeek / normal : null,
      };
    })
    .filter((r) => r.weeks.some((w) => w > 0));

  const qs = (x?: string) => (x ? `?k=${x}` : "");
  const chips = kitchens.length > 1 && (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <Link href="/supplies/usage" className={`chip px-3 py-1.5 ${!kitchenId ? "bg-brand text-brand-ink" : "bg-surface text-muted border border-line"}`}>All kitchens</Link>
      {kitchens.map((x) => (
        <Link key={x.id} href={`/supplies/usage${qs(x.id)}`} className={`chip px-3 py-1.5 ${kitchenId === x.id ? "bg-brand text-brand-ink" : "bg-surface text-muted border border-line"}`}>{x.name}</Link>
      ))}
    </div>
  );

  if (rows.length === 0) {
    return (
      <>
        {chips}
        <Empty title="No usage recorded yet" text="When staff log what they use, waste or count, this page shows how much goes out each week and warns you when it's too much." />
      </>
    );
  }

  // Items use different units (pcs, kg, L…), so to add them up each item is measured
  // against its own average week: 100% = an average week for that item. No prices involved.
  const share = (r: Row, qty: number) => (r.avg > 0 ? qty / r.avg : 0);
  const weekIndex = Array.from({ length: WEEKS }, (_, w) => Math.round((rows.reduce((a, r) => a + share(r, r.weeks[w]), 0) / rows.length) * 100));
  const thisIdx = weekIndex[WEEKS - 1];
  const normalIdx = weekIndex.slice(WEEKS - 5, WEEKS - 1).reduce((a, b) => a + b, 0) / 4;
  const maxIdx = Math.max(100, ...weekIndex);

  const tooMuch = rows.filter((r) => r.ratio != null && r.ratio >= HIGH && r.thisWeek - r.normal >= 1)
    .sort((a, b) => (b.ratio ?? 0) - (a.ratio ?? 0));
  const watch = rows.filter((r) => r.ratio != null && r.ratio >= WATCH && !tooMuch.includes(r));
  const usedNow = rows.filter((r) => r.thisWeek > 0).length;
  const sorted = [...rows].sort((a, b) => (b.ratio ?? 0) - (a.ratio ?? 0) || share(b, b.thisWeek) - share(a, a.thisWeek));

  // Per category: quantities by unit this week, and change vs a normal week.
  const byCat = new Map<string, { now: number; normal: number; units: Map<string, number> }>();
  for (const r of rows) {
    const c = byCat.get(r.category) ?? { now: 0, normal: 0, units: new Map<string, number>() };
    c.now += share(r, r.thisWeek); c.normal += share(r, r.normal);
    if (r.thisWeek) c.units.set(r.unit, (c.units.get(r.unit) ?? 0) + r.thisWeek);
    byCat.set(r.category, c);
  }
  const cats = [...byCat].filter(([, v]) => v.now || v.normal).sort((a, b) => b[1].now - a[1].now);
  const maxCat = Math.max(0.01, ...cats.map(([, v]) => Math.max(v.now, v.normal)));
  const pct = (a: number, b: number) => `${a >= b ? "+" : "−"}${Math.abs(Math.round((a / b - 1) * 100))}%`;

  return (
    <div className="fade-in">
      {chips}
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
        <Kpi label="Items used this week" value={`${usedNow} / ${rows.length}`} sub="items with any use, waste or missing stock" />
        <Kpi label="Usage vs normal" value={normalIdx ? pct(thisIdx, normalIdx) : "—"} sub={normalIdx ? (thisIdx > normalIdx ? "more than a normal week" : "less than a normal week") : "not enough history yet"}
          tone={normalIdx && thisIdx > normalIdx * WATCH ? "text-neg" : normalIdx ? "text-pos" : undefined} />
        <Kpi label="Items above normal" value={String(tooMuch.length + watch.length)} sub={`${tooMuch.length} far above, ${watch.length} slightly above`}
          tone={tooMuch.length ? "text-neg" : watch.length ? "text-warn" : "text-pos"} />
        <Kpi label="Most above normal" value={tooMuch[0] ? pct(tooMuch[0].thisWeek, tooMuch[0].normal) : watch[0] && watch[0].ratio ? pct(watch[0].thisWeek, watch[0].normal) : "—"}
          sub={(tooMuch[0] ?? watch[0])?.name ?? "nothing above normal"} tone={tooMuch[0] ? "text-neg" : watch[0] ? "text-warn" : undefined} />
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <section className="card p-5">
          <h2 className="font-semibold">Usage per week</h2>
          <p className="mb-3 text-xs text-muted">All items together. 100% is an average week.</p>
          <div className="relative flex h-40 items-end gap-2">
            <div className="pointer-events-none absolute inset-x-0 border-t border-dashed border-ink/30" style={{ bottom: `${(100 / maxIdx) * 100}%` }} />
            {weekIndex.map((v, i) => (
              <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${v}% of an average week`}>
                <span className="num text-[10px] text-faint">{v ? `${v}%` : ""}</span>
                <div className={`w-full max-w-10 rounded-md ${i === WEEKS - 1 ? (normalIdx && v > normalIdx * WATCH ? "bg-neg" : "bg-brand") : "bg-faint/60"}`} style={{ height: `${(v / maxIdx) * 100}%` }} />
              </div>
            ))}
          </div>
          <div className="mt-1 flex gap-2 text-[10px] text-faint">
            {weekIndex.map((_, i) => <span key={i} className="flex-1 text-center">{i === WEEKS - 1 ? "This wk" : `${WEEKS - 1 - i}w ago`}</span>)}
          </div>
        </section>

        <section className="card p-5">
          <h2 className="mb-3 font-semibold">By category · this week vs normal</h2>
          <ul className="space-y-3">
            {cats.map(([c, v]) => {
              const hot = v.normal && v.now > v.normal * HIGH;
              return (
                <li key={c}>
                  <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                    <span className="truncate">{c}</span>
                    <span className={`num shrink-0 text-xs font-medium ${hot ? "text-neg" : "text-muted"}`}>{v.normal ? pct(v.now, v.normal) : "new"}</span>
                  </div>
                  <div className="relative h-1.5 overflow-hidden rounded-full bg-surface-2">
                    <div className={`h-full rounded-full ${hot ? "bg-neg" : "bg-brand"}`} style={{ width: `${(v.now / maxCat) * 100}%` }} />
                    {v.normal > 0 && <div className="absolute inset-y-0 w-0.5 bg-ink/60" style={{ left: `${(v.normal / maxCat) * 100}%` }} title="Normal week" />}
                  </div>
                  <p className="num mt-1 truncate text-xs text-faint">{[...v.units].map(([u, q]) => qtyUnit(q, u)).join(" · ") || "nothing used this week"}</p>
                </li>
              );
            })}
          </ul>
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
                  <span className="num hidden text-right text-sm text-muted md:block">{r.normal ? qtyUnit(r.normal, r.unit) : "—"}</span>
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
    </div>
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
