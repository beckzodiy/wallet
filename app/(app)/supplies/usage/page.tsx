import { Suspense } from "react";
import Link from "next/link";
import { getWorkspace } from "@/lib/workspace";
import { FAST, computeItem, isStorage, loadSupplies, qtyUnit, weeklySeries } from "@/lib/supplies";
import { PageHeader, Empty } from "@/components/page-header";
import { UsageSkeleton } from "./skeleton";

export const metadata = { title: "Supply usage" };

const WEEKS = 8;
// A kitchen's usage is what storage gives it. Pace = how fast its last give was used up
// (days until the next give of the same item) vs its usual pace. "Too fast" = this many times usual.
const HIGH = FAST;
const WATCH = 1.2;

type Row = {
  id: string; name: string; kitchenName: string; category: string; unit: string;
  weeks: number[];      // given per week, oldest first
  avg: number;          // average week over the whole 8 weeks, to compare items with different units
  thisWeek: number; normal: number;
  ratio: number | null; // pace of the last finished give vs usual (2 = used twice as fast)
  last: { qty: number; days: number } | null; usualDays: number | null;
};

export default async function SupplyUsagePage({ searchParams }: { searchParams: Promise<{ k?: string }> }) {
  const sp = await searchParams;
  return (
    <>
      <Link href="/supplies" className="mb-4 inline-block text-sm text-muted hover:text-ink">← Supplies</Link>
      <PageHeader title="Usage" subtitle="What each kitchen gets from storage, and which items it used up faster than usual." />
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
  // The storage room is not a kitchen: only kitchens use supplies.
  const kitchenList = kitchens.filter((x) => !isStorage(x.name));
  const kitchenId = kitchenList.some((x) => x.id === k) ? k : undefined;

  const byItem = new Map<string, typeof moves>();
  for (const m of moves) (byItem.get(m.itemId) ?? byItem.set(m.itemId, []).get(m.itemId)!).push(m);

  const rows: Row[] = items
    .filter((i) => !i.archived && !isStorage(i.kitchenName) && (!kitchenId || i.kitchenId === kitchenId))
    .map((i) => {
      const s = computeItem(i, byItem.get(i.id) ?? [], ws.today, cur);
      const weeks = weeklySeries(s.moves, s.lossById, ws.today, WEEKS).map((w) => w.use);
      const thisWeek = weeks[WEEKS - 1];
      const before = weeks.slice(WEEKS - 5, WEEKS - 1);
      const active = before.filter((w) => w > 0);
      const normal = active.length >= 2 ? before.reduce((a, b) => a + b, 0) / before.length : 0;
      return {
        id: i.id, name: i.name, kitchenName: i.kitchenName, category: i.category, unit: i.unit,
        weeks, avg: weeks.reduce((a, b) => a + b, 0) / WEEKS, thisWeek, normal,
        ratio: s.paceRatio, last: s.lastLasted, usualDays: s.usualDays,
      };
    })
    .filter((r) => r.weeks.some((w) => w > 0));

  const qs = (x?: string) => (x ? `?k=${x}` : "");
  const chips = kitchenList.length > 1 && (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <Link href="/supplies/usage" className={`chip px-3 py-1.5 ${!kitchenId ? "bg-brand text-brand-ink" : "bg-surface text-muted border border-line"}`}>All kitchens</Link>
      {kitchenList.map((x) => (
        <Link key={x.id} href={`/supplies/usage${qs(x.id)}`} className={`chip px-3 py-1.5 ${kitchenId === x.id ? "bg-brand text-brand-ink" : "bg-surface text-muted border border-line"}`}>{x.name}</Link>
      ))}
    </div>
  );

  if (rows.length === 0) {
    return (
      <>
        {chips}
        <Empty title="Nothing given to kitchens yet" text="Give items from the storage room with Give →. Each give counts as that kitchen's usage, and from the second give of an item this page shows how fast it was used." />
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

  const tooMuch = rows.filter((r) => r.ratio != null && r.ratio >= HIGH)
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
          <h2 className="font-semibold text-neg">⚠️ Used up faster than usual · {tooMuch.length} {tooMuch.length === 1 ? "item" : "items"}</h2>
          <ul className="mt-3 grid gap-2 md:grid-cols-2">
            {tooMuch.map((r) => (
              <li key={r.id}>
                <Link href={`/supplies/${r.id}`} className="block rounded-xl bg-surface px-3 py-2.5 text-sm">
                  <b>{r.name}</b> <span className="text-xs text-muted">· {r.kitchenName}</span><br />
                  <span className="text-neg">{r.last ? `${qtyUnit(r.last.qty, r.unit)} lasted ${r.last.days} ${r.last.days === 1 ? "day" : "days"}` : ""}</span>
                  <span className="text-muted">, about {pct(r.ratio ?? 1, 1)} faster than usual</span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">Ask the kitchen why: more guests, spills, wrong dosing, or items leaving the kitchen.</p>
        </section>
      ) : (
        <section className="mb-4 rounded-2xl border border-pos/30 bg-pos/10 px-5 py-4 text-sm">
          <b className="text-pos">✓ No kitchen used an item up faster than usual.</b>
        </section>
      )}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Items given this week" value={`${usedNow} / ${rows.length}`} sub="kitchen items that got a give this week" />
        <Kpi label="Given vs normal week" value={normalIdx ? pct(thisIdx, normalIdx) : "—"} sub={normalIdx ? (thisIdx > normalIdx ? "more than a normal week" : "less than a normal week") : "not enough history yet"}
          tone={normalIdx && thisIdx > normalIdx * WATCH ? "text-neg" : normalIdx ? "text-pos" : undefined} />
        <Kpi label="Used faster than usual" value={String(tooMuch.length + watch.length)} sub={`${tooMuch.length} far faster, ${watch.length} slightly faster`}
          tone={tooMuch.length ? "text-neg" : watch.length ? "text-warn" : "text-pos"} />
        <Kpi label="Fastest vs usual" value={tooMuch[0]?.ratio ? pct(tooMuch[0].ratio, 1) : watch[0]?.ratio ? pct(watch[0].ratio, 1) : "—"}
          sub={(tooMuch[0] ?? watch[0])?.name ?? "nothing faster than usual"} tone={tooMuch[0] ? "text-neg" : watch[0] ? "text-warn" : undefined} />
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <section className="card p-5">
          <h2 className="font-semibold">Given to kitchens per week</h2>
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
          <h2 className="mb-3 font-semibold">By category · given this week vs normal</h2>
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
                  <p className="num mt-1 truncate text-xs text-faint">{[...v.units].map(([u, q]) => qtyUnit(q, u)).join(" · ") || "nothing given this week"}</p>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-xs text-faint">The thin line marks a normal week.</p>
        </section>
      </div>

      <section className="card mt-4 overflow-hidden">
        <div className="hidden grid-cols-[2fr_1fr_1fr_1fr_8rem] gap-3 border-b border-line px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-faint md:grid">
          <span>Item</span><span className="text-right">Last give lasted</span><span className="text-right">Usually lasts</span><span className="text-right">Pace</span><span className="text-right">Given, 8 weeks</span>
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
                  <span className="num text-right text-sm font-semibold">{r.last ? `${qtyUnit(r.last.qty, r.unit)} · ${r.last.days}d` : "—"}</span>
                  <span className="num hidden text-right text-sm text-muted md:block">{r.usualDays != null ? `~${Math.round(r.usualDays)} days` : "—"}</span>
                  <span className={`num hidden text-right text-sm font-medium md:block ${level}`}>{r.ratio != null ? `${pct(r.ratio, 1)}` : "new"}</span>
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
      <p className="mt-3 text-xs text-faint">Each give is what the kitchen used until its next give of the same item. Pace compares the last give with the item&apos;s usual. ⚠️ shows when it went at least 50% faster. + means faster, − slower.</p>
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
