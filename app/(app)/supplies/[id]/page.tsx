import Link from "next/link";
import { notFound } from "next/navigation";
import { getWorkspace } from "@/lib/workspace";
import { getAccounts } from "@/lib/finance";
import { computeItem, fmtQty, isStorage, loadSupplies, supplyCategories, qtyUnit, weeklySeries } from "@/lib/supplies";
import { formatMoney } from "@/lib/money";
import { dayLabel } from "@/lib/dates";
import { DeleteSupplyMove, GiveDialog, SupplyItemDialog, SupplyMoveDialog } from "@/components/supply-forms";

const KIND = {
  purchase: { label: "Bought", cls: "bg-pos/15 text-pos", sign: "+" },
  use: { label: "Used", cls: "bg-surface-2 text-muted", sign: "−" }, // older entries, before gives counted as usage
  waste: { label: "Wasted", cls: "bg-neg/12 text-neg", sign: "−" },
  count: { label: "Counted", cls: "bg-brand/15 text-brand", sign: "=" },
  in: { label: "Given", cls: "bg-pos/15 text-pos", sign: "+" },
  out: { label: "Given out", cls: "bg-brand/15 text-brand", sign: "−" },
};

export default async function SupplyItemPage({ params }: { params: Promise<{ id: string }> }) {
  const ws = await getWorkspace();
  const { id } = await params;
  const [{ kitchens, items, moves }, accounts] = await Promise.all([loadSupplies(ws.company.id), getAccounts(ws.company.id, false)]);
  const item = items.find((i) => i.id === id);
  if (!item) notFound();
  const s = computeItem(item, moves.filter((m) => m.itemId === id), ws.today, ws.company.defaultCurrency);
  const weeks = weeklySeries(s.moves, s.lossById, ws.today, 8, s.storage);
  const fast = s.flags.some((f) => f.kind === "spike");
  const maxW = Math.max(1, ...weeks.map((w) => w.use + w.waste + w.loss));
  const accOpts = accounts.map((a) => ({ id: a.id, name: a.name, currency: a.currency }));
  const wasteByReason = new Map<string, number>();
  for (const m of s.moves) if (m.kind === "waste") wasteByReason.set(m.reason || "Other", (wasteByReason.get(m.reason || "Other") ?? 0) + m.qty);

  return (
    <>
      <Link href="/supplies" className="mb-4 inline-block text-sm text-muted hover:text-ink">← Supplies</Link>
      <div className="card mb-4 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold">{item.name}{item.archived ? <span className="chip ml-2 bg-surface-2 text-muted">archived</span> : null}</h1>
          <p className="text-sm text-muted">{item.kitchenName} · {item.category} · counted in {item.unit}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {s.storage && <GiveDialog item={s} kitchens={kitchens.filter((k) => !isStorage(k.name))} today={ws.today} />}
          <SupplyMoveDialog kind="waste" item={s} accounts={accOpts} today={ws.today} />
          <SupplyMoveDialog kind="purchase" item={s} accounts={accOpts} today={ws.today} />
          {s.storage && <SupplyMoveDialog kind="count" item={s} accounts={accOpts} today={ws.today} />}
          <SupplyItemDialog kitchens={[...kitchens.filter((k) => isStorage(k.name)), ...kitchens.filter((k) => !isStorage(k.name))]} categories={supplyCategories(items)} init={{ id: item.id, name: item.name, kitchenId: item.kitchenId, category: item.category, unit: item.unit, minStock: item.minStock, archived: !!item.archived }} />
        </div>
      </div>

      {s.flags.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {s.flags.map((f) => <span key={f.kind} className={`chip px-3 py-1.5 ${f.kind === "nocount" ? "bg-surface-2 text-muted" : f.kind === "low" || f.kind === "price" ? "bg-warn/15 text-warn" : "bg-neg/12 text-neg"}`}>{f.text}</span>)}
        </div>
      )}

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {s.storage ? (
          <>
            <Stat label="In stock" value={qtyUnit(s.stock, item.unit)} sub={s.daysLeft == null ? "nothing given out yet" : `lasts ~${s.daysLeft} days`} />
            <Stat label="Given out per week" value={qtyUnit(s.weeklyUse, item.unit)} sub={`last 7 days: ${fmtQty(s.last7)}`} />
          </>
        ) : (
          <>
            <Stat label="Last given" value={s.lastGiven ? qtyUnit(s.lastGivenQty, item.unit) : "—"} sub={s.lastGiven ? dayLabel(s.lastGiven, true) : "nothing given yet"} />
            <Stat label="One give lasts" value={s.usualDays == null ? "—" : `~${Math.round(s.usualDays)} days`}
              sub={s.lastLasted ? `last ${qtyUnit(s.lastLasted.qty, item.unit)}: ${s.lastLasted.days} ${s.lastLasted.days === 1 ? "day" : "days"}${fast ? " ⚠️" : ""}` : "shows after the second give"} tone={fast ? "text-neg" : undefined} />
          </>
        )}
        <Stat label="Average price" value={s.avgUnitCost ? `${formatMoney(Math.round(s.avgUnitCost), s.currency)}/${item.unit}` : "—"}
          sub={s.lastUnitCost ? `last ${formatMoney(Math.round(s.lastUnitCost), s.currency)}${s.priceChangePct ? ` (${s.priceChangePct > 0 ? "+" : ""}${s.priceChangePct}%)` : ""}` : s.storage ? "no purchases" : s.avgUnitCost ? "at storage price" : "no purchases"} />
        {s.storage ? (
          <Stat label="Lost this month" value={formatMoney(s.wasteCostMonth + s.lossCostMonth, s.currency)} sub={`${fmtQty(s.wasteQtyMonth)} wasted · ${fmtQty(s.lossQtyMonth)} missing`} />
        ) : (
          <Stat label="Use per week" value={s.weeklyUse ? qtyUnit(s.weeklyUse, item.unit) : "—"} sub={`given last 7 days: ${fmtQty(s.last7)}`} />
        )}
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <section className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">{s.storage ? "Going out per week" : "Given per week"}</h2>
            {s.storage && <div className="flex gap-3 text-xs text-muted">
              <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-faint" />Given out</span>
              <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-neg" />Wasted</span>
              <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-warn" />Missing</span>
            </div>}
          </div>
          <div className="flex h-40 items-end gap-2">
            {weeks.map((w, i) => {
              const total = w.use + w.waste + w.loss;
              return (
                <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${s.storage ? "Given out" : "Given"} ${fmtQty(w.use)}, wasted ${fmtQty(w.waste)}, missing ${fmtQty(w.loss)}`}>
                  <span className="num text-[10px] text-faint">{total ? fmtQty(total) : ""}</span>
                  <div className="flex w-full max-w-10 flex-col-reverse overflow-hidden rounded-md" style={{ height: `${(total / maxW) * 100}%` }}>
                    <div className="bg-faint" style={{ flex: w.use }} /><div className="bg-neg" style={{ flex: w.waste }} /><div className="bg-warn" style={{ flex: w.loss }} />
                  </div>
                  <span className="text-[10px] text-muted">{i === 7 ? "now" : `-${7 - i}w`}</span>
                </div>
              );
            })}
          </div>
        </section>
        <section className="card p-5">
          <h2 className="mb-3 font-semibold">Waste reasons</h2>
          {wasteByReason.size === 0 ? <p className="text-sm text-muted">No waste recorded. 👍</p> : (
            <ul className="space-y-2 text-sm">
              {[...wasteByReason].sort((a, b) => b[1] - a[1]).map(([r, q]) => (
                <li key={r} className="flex justify-between"><span>{r}</span><span className="num font-medium text-neg">{qtyUnit(q, item.unit)}</span></li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="card overflow-hidden">
        <h2 className="border-b border-line px-5 py-3.5 text-sm font-semibold">History <span className="text-faint">({s.moves.length})</span></h2>
        {s.moves.length === 0 ? <p className="px-5 py-10 text-center text-sm text-muted">{s.storage ? "Nothing recorded yet. Start with a purchase or a stock count." : "Nothing given yet. Give it from the storage room."}</p> : (
          <ul className="divide-y divide-line">
            {s.moves.map((m) => {
              const k = KIND[m.kind];
              const loss = m.kind === "count" ? s.lossById.get(m.id) ?? 0 : 0;
              return (
                <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                  <span className={`chip w-20 justify-center ${k.cls}`}>{k.label}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {k.sign}{qtyUnit(m.qty, item.unit)}
                      {m.kind === "purchase" && m.costMinor > 0 && <span className="text-muted"> · {formatMoney(m.costMinor, m.currency)}</span>}
                      {m.kind === "waste" && m.reason && <span className="text-neg"> · {m.reason}</span>}
                      {m.kind === "count" && loss > 0 && <span className="text-neg"> · {fmtQty(loss)} missing</span>}
                      {m.kind === "count" && loss < 0 && <span className="text-warn"> · {fmtQty(-loss)} more than expected</span>}
                    </p>
                    <p className="truncate text-xs text-muted">{dayLabel(m.date, true)}{m.staffName ? <> · by <b className="text-ink">{m.staffName}</b></> : ""}{m.note ? ` · ${m.note}` : ""}{m.transactionId ? " · in cash book" : ""}</p>
                  </div>
                  {s.storage && <p className="num text-xs text-faint">stock {fmtQty(s.runStock.get(m.id) ?? 0)}</p>}
                  <DeleteSupplyMove id={m.id} linked={!!m.transactionId} transfer={m.kind === "in" || m.kind === "out"} />
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className={`num mt-1 truncate text-lg font-bold ${tone ?? ""}`}>{value}</p>
      <p className="truncate text-xs text-faint">{sub}</p>
    </div>
  );
}
