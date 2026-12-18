import { Suspense } from "react";
import Loading from "./loading";
import Link from "next/link";
import { getWorkspace } from "@/lib/workspace";
import { getAccounts } from "@/lib/finance";
import { computeItem, fmtQty, isStorage, loadSupplies, qtyUnit, supplyCategories, type Flag, type ItemStats } from "@/lib/supplies";
import { formatMoney } from "@/lib/money";
import { dayLabel, monthLabel } from "@/lib/dates";
import { PageHeader, Empty } from "@/components/page-header";
import { GiveDialog, KitchenDialog, SupplyItemDialog, SupplyMoveDialog } from "@/components/supply-forms";

export const metadata = { title: "Supplies" };

const FLAG_STYLE: Record<Flag["kind"], string> = {
  out: "bg-neg/12 text-neg", low: "bg-warn/15 text-warn", spike: "bg-neg/12 text-neg", price: "bg-warn/15 text-warn",
  loss: "bg-neg/12 text-neg", waste: "bg-neg/12 text-neg", nocount: "bg-surface-2 text-muted",
};
const FAST_LABEL = "50%+";
const FLAG_ICON: Record<Flag["kind"], string> = { out: "⛔", low: "📦", spike: "📈", price: "💸", loss: "🕳️", waste: "🗑️", nocount: "📋" };

// A new key on every filter change, so tapping a chip shows the skeleton at once.
export default async function SuppliesPage({ searchParams }: { searchParams: Promise<{ k?: string; archived?: string }> }) {
  const sp = await searchParams;
  return (
    <Suspense key={`${sp.k ?? ""}|${sp.archived ?? ""}`} fallback={<Loading />}>
      <Body sp={sp} />
    </Suspense>
  );
}

async function Body({ sp }: { sp: { k?: string; archived?: string } }) {
  const ws = await getWorkspace();
  const [{ kitchens, items, moves }, accounts] = await Promise.all([loadSupplies(ws.company.id), getAccounts(ws.company.id, false)]);
  const cur = ws.company.defaultCurrency;
  const month = ws.today.slice(0, 7);
  const kitchenId = kitchens.some((k) => k.id === sp.k) ? sp.k : undefined;

  const byItem = new Map<string, typeof moves>();
  for (const m of moves) (byItem.get(m.itemId) ?? byItem.set(m.itemId, []).get(m.itemId)!).push(m);
  const stats: ItemStats[] = items
    .filter((i) => (!kitchenId || i.kitchenId === kitchenId) && (sp.archived ? i.archived : !i.archived))
    .map((i) => computeItem(i, byItem.get(i.id) ?? [], ws.today, cur));

  const sum = (f: (s: ItemStats) => number) => stats.reduce((a, s) => a + f(s), 0);
  const spend = sum((s) => s.spendMonth), spendPrev = sum((s) => s.spendPrevMonth);
  const waste = sum((s) => s.wasteCostMonth), loss = sum((s) => s.lossCostMonth);
  const ORDER = "outlowspikelosswasteprice";
  const attention = stats.flatMap((s) => s.flags.filter((f) => f.kind !== "nocount").map((f) => ({ s, f })))
    .sort((a, b) => ORDER.indexOf(a.f.kind) - ORDER.indexOf(b.f.kind));
  const uncounted = stats.filter((s) => s.flags.some((f) => f.kind === "nocount")).length;
  const byCat = new Map<string, number>();
  for (const s of stats) if (s.spendMonth) byCat.set(s.category, (byCat.get(s.category) ?? 0) + s.spendMonth);
  const cats = [...byCat].sort((a, b) => b[1] - a[1]);
  const accOpts = accounts.map((a) => ({ id: a.id, name: a.name, currency: a.currency }));
  const qs = (k?: string) => (k ? `?k=${k}` : "");
  // The storage room is not a kitchen: it keeps stock and gives items out. Kitchens use what they are given.
  const rooms = kitchens.filter((k) => isStorage(k.name));
  const kitchenOpts = kitchens.filter((k) => !isStorage(k.name));
  const stored = stats.filter((s) => s.storage);
  const inKitchens = stats.filter((s) => !s.storage);
  const usageAlerts = inKitchens.filter((s) => s.flags.some((f) => f.kind === "spike")).length;
  const stockAlerts = stored.filter((s) => s.flags.some((f) => f.kind === "out" || f.kind === "low")).length;
  const dialogPlaces = [...rooms, ...kitchenOpts];
  const chip = (on: boolean) => `chip px-3 py-1.5 ${on ? "bg-brand text-brand-ink" : "bg-surface text-muted border border-line"}`;
  const btnRow = "col-span-2 flex flex-wrap gap-1.5 md:col-span-1 md:justify-end";

  return (
    <>
      <PageHeader title="Supplies" subtitle="Buy into storage, give to kitchens. Each give is that kitchen's usage.">
        <Link href={`/supplies/usage${kitchenOpts.some((k) => k.id === kitchenId) ? qs(kitchenId) : ""}`} className="btn-ghost">📊 Usage{usageAlerts > 0 && <span className="chip bg-neg text-white px-1.5 py-0">{usageAlerts}</span>}</Link>
        <KitchenDialog />
        <SupplyItemDialog kitchens={dialogPlaces} defaultKitchen={kitchenId ?? rooms[0]?.id} categories={supplyCategories(items)} />
      </PageHeader>

      {kitchens.length === 0 ? (
        <Empty title="Start with your storage room and kitchens" text="Add a location named Storage for the stock you buy, then each kitchen or bar you give supplies to.">
          <KitchenDialog />
        </Empty>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Link href="/supplies" className={chip(!kitchenId)}>All</Link>
            {rooms.map((k) => <Link key={k.id} href={`/supplies${qs(k.id)}`} className={chip(kitchenId === k.id)}>📦 {k.name}</Link>)}
            {rooms.length > 0 && kitchenOpts.length > 0 && <span className="mx-1 h-5 w-px bg-line" aria-hidden />}
            {kitchenOpts.map((k) => <Link key={k.id} href={`/supplies${qs(k.id)}`} className={chip(kitchenId === k.id)}>{k.name}</Link>)}
            {kitchenId && <KitchenDialog init={kitchens.find((k) => k.id === kitchenId)} />}
          </div>

          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label={`Spent · ${monthLabel(month)}`} value={formatMoney(spend, cur)}
              sub={spendPrev ? `${spend >= spendPrev ? "▲" : "▼"} ${Math.abs(Math.round(((spend - spendPrev) / spendPrev) * 100))}% vs last month` : "on supplies"}
              tone={spendPrev && spend > spendPrev ? "text-neg" : undefined} />
            <Kpi label="Storage running low" value={String(stockAlerts)} sub={stockAlerts ? "out of stock or low" : "storage stock is fine"} valueTone={stockAlerts ? "text-warn" : "text-pos"} />
            <Kpi label="Kitchens using too fast" value={String(usageAlerts)} sub={`items used ${FAST_LABEL} faster than usual`} valueTone={usageAlerts ? "text-neg" : "text-pos"} />
            <Kpi label="Wasted or missing" value={formatMoney(waste + loss, cur)} sub={uncounted ? `${uncounted} storage ${uncounted === 1 ? "item" : "items"} not counted in 2 weeks` : "recorded waste and stock-count gaps"} valueTone={waste + loss ? "text-neg" : undefined} />
          </section>

          {attention.length > 0 && (
            <section className="card mt-4 p-5">
              <h2 className="mb-3 font-semibold">Needs attention</h2>
              <ul className="grid gap-2 md:grid-cols-2">
                {attention.slice(0, 12).map(({ s, f }, i) => (
                  <li key={s.id + f.kind + i}>
                    <Link href={`/supplies/${s.id}`} className={`flex items-start gap-2.5 rounded-xl px-3 py-2.5 text-sm ${FLAG_STYLE[f.kind]}`}>
                      <span aria-hidden>{FLAG_ICON[f.kind]}</span>
                      <span className="min-w-0"><b className="text-ink">{s.name}</b> <span className="text-xs text-muted">· {s.kitchenName}</span><br />{f.text}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {stats.length === 0 && (
            <div className="mt-4"><Empty title={sp.archived ? "No archived items" : "No supply items yet"} text="Add the things you buy again and again to your storage room." /></div>
          )}

          {stored.length > 0 && (
            <section className="card mt-4 overflow-hidden">
              <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">📦 Storage room stock</h2>
              <div className="hidden grid-cols-[2fr_1fr_1fr_1fr_1fr_auto] gap-3 border-b border-line px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-faint md:grid">
                <span>Item</span><span className="text-right">In stock</span><span className="text-right">Given / week</span><span className="text-right">Lasts</span><span className="text-right">This month</span><span className="w-[13.5rem]" />
              </div>
              <ul className="divide-y divide-line">
                {stored.map((s) => {
                  const bad = s.flags.some((f) => f.kind === "out" || f.kind === "low");
                  return (
                    <li key={s.id} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 px-4 py-3 md:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto]">
                      <Link href={`/supplies/${s.id}`} className="min-w-0">
                        <p className="truncate font-medium hover:underline">{s.name}
                          {s.flags.filter((f) => f.kind !== "nocount").map((f) => <span key={f.kind} title={f.text} className="ml-1.5 text-xs">{FLAG_ICON[f.kind]}</span>)}
                        </p>
                        <p className="truncate text-xs text-muted">{s.category}{rooms.length > 1 && !kitchenId ? ` · ${s.kitchenName}` : ""}</p>
                      </Link>
                      <p className={`num text-right text-sm font-semibold ${bad ? "text-neg" : ""}`}>{fmtQty(s.stock)} <span className="text-xs font-normal text-muted">{s.unit}</span></p>
                      <p className="num hidden text-right text-sm text-muted md:block">{s.weeklyUse ? fmtQty(s.weeklyUse) : "—"}</p>
                      <p className="num hidden text-right text-sm text-muted md:block">{s.daysLeft == null ? "—" : `${s.daysLeft} days`}</p>
                      <p className="num hidden text-right text-sm md:block">{s.spendMonth ? formatMoney(s.spendMonth, s.currency) : "—"}</p>
                      <div className={btnRow}>
                        <GiveDialog compact item={s} kitchens={kitchenOpts} today={ws.today} />
                        <SupplyMoveDialog compact kind="waste" item={s} accounts={accOpts} today={ws.today} />
                        <SupplyMoveDialog compact kind="purchase" item={s} accounts={accOpts} today={ws.today} />
                        <SupplyMoveDialog compact kind="count" item={s} accounts={accOpts} today={ws.today} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {inKitchens.length > 0 && (
            <section className="card mt-4 overflow-hidden">
              <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">Kitchens · what they use</h2>
              <div className="hidden grid-cols-[2fr_1fr_1fr_1fr_1fr_auto] gap-3 border-b border-line px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-faint md:grid">
                <span>Item</span><span className="text-right">Last given</span><span className="text-right">One give lasts</span><span className="text-right">Use / week</span><span className="text-right">This month</span><span className="w-[8rem]" />
              </div>
              <ul className="divide-y divide-line">
                {inKitchens.map((s) => {
                  const fast = s.flags.some((f) => f.kind === "spike");
                  return (
                    <li key={s.id} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 px-4 py-3 md:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto]">
                      <Link href={`/supplies/${s.id}`} className="min-w-0">
                        <p className="truncate font-medium hover:underline">{s.name}
                          {s.flags.map((f) => <span key={f.kind} title={f.text} className="ml-1.5 text-xs">{FLAG_ICON[f.kind]}</span>)}
                        </p>
                        <p className="truncate text-xs text-muted">{s.category}{!kitchenId ? ` · ${s.kitchenName}` : ""}</p>
                      </Link>
                      <p className="num text-right text-sm">{s.lastGiven ? <>{qtyUnit(s.lastGivenQty, s.unit)}<span className="block text-xs text-muted">{dayLabel(s.lastGiven)}</span></> : "—"}</p>
                      <p className={`num hidden text-right text-sm md:block ${fast ? "font-semibold text-neg" : "text-muted"}`}>
                        {s.usualDays == null ? "—" : `~${Math.round(s.usualDays)} days`}
                        {fast && s.lastLasted && <span className="block text-xs">last: {s.lastLasted.days} {s.lastLasted.days === 1 ? "day" : "days"}</span>}
                      </p>
                      <p className="num hidden text-right text-sm text-muted md:block">{s.weeklyUse ? fmtQty(s.weeklyUse) : "—"}</p>
                      <p className="num hidden text-right text-sm md:block">{s.spendMonth ? formatMoney(s.spendMonth, s.currency) : "—"}</p>
                      <div className={btnRow}>
                        <SupplyMoveDialog compact kind="waste" item={s} accounts={accOpts} today={ws.today} />
                        <SupplyMoveDialog compact kind="purchase" item={s} accounts={accOpts} today={ws.today} />
                      </div>
                    </li>
                  );
                })}
              </ul>
              <p className="border-t border-line px-4 py-2.5 text-xs text-faint">A give is what the kitchen used until it takes the same item again. Two gives are needed before the pace shows.</p>
            </section>
          )}

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {cats.length > 0 && (
              <section className="card p-5">
                <h2 className="mb-3 font-semibold">Spending by category · {monthLabel(month)}</h2>
                <ul className="space-y-3">
                  {cats.map(([c, v]) => (
                    <li key={c}>
                      <div className="mb-1 flex justify-between text-sm"><span>{c}</span><span className="num font-medium">{formatMoney(v, cur)}</span></div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full bg-brand" style={{ width: `${(v / cats[0][1]) * 100}%` }} /></div>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section className="card p-5 text-sm text-muted">
              <h2 className="mb-2 font-semibold text-ink">How to cut waste with this</h2>
              <ol className="list-decimal space-y-1.5 pl-5">
                <li><b className="text-ink">Buy into storage.</b> You see real cost per item and price jumps.</li>
                <li><b className="text-ink">Give to kitchens with Give →.</b> Each give counts as that kitchen&apos;s usage, and the days until its next give show how fast it went.</li>
                <li><b className="text-ink">Count the storage shelf every week.</b> Anything missing that nobody gave out shows up as <i>missing</i>.</li>
                <li><b className="text-ink">Watch 📈.</b> A give used up 50% faster than usual means overuse or leakage.</li>
              </ol>
              <Link href={sp.archived ? "/supplies" : "/supplies?archived=1"} className="mt-3 inline-block text-xs font-medium hover:text-ink">{sp.archived ? "← Active items" : "Show archived items →"}</Link>
            </section>
          </div>
        </>
      )}
    </>
  );
}

function Kpi({ label, value, sub, tone, valueTone }: { label: string; value: string; sub: string; tone?: string; valueTone?: string }) {
  return (
    <div className="card p-4 sm:p-5">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className={`num mt-1.5 truncate text-lg font-bold tracking-tight sm:text-2xl ${valueTone ?? ""}`}>{value}</p>
      <p className={`mt-1 truncate text-xs ${tone ?? "text-faint"}`}>{sub}</p>
    </div>
  );
}
