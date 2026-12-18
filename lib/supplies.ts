import "server-only";
import { all } from "./db";
import { addMonths } from "./dates";

export const SUPPLY_CATEGORIES = ["Cleaning", "Disposables", "Paper & tissue", "Dishwashing", "Kitchen tools", "Gas & fuel", "Packaging", "Other"];
/** Default categories first, then any custom ones already used by this company's items. */
export function supplyCategories(items: { category: string }[]) {
  const extra = [...new Set(items.map((i) => i.category).filter((c) => c && !SUPPLY_CATEGORIES.includes(c)))]
    .sort((a, b) => a.localeCompare(b));
  return [...SUPPLY_CATEGORIES.filter((c) => c !== "Other"), ...extra, "Other"];
}
export const SUPPLY_UNITS = ["pcs", "pack", "box", "roll", "bottle", "kg", "g", "L", "ml", "bag", "can"];
export const WASTE_REASONS = ["Expired", "Spoiled", "Damaged / broken", "Spilled", "Over-used", "Wrong order", "Other"];

export type Kitchen = { id: string; name: string };

/** A location named "Storage" (or Store room, Sklad, Склад…) is the storage room: you buy into it and give items out to kitchens. */
export function isStorage(name: string) {
  return /^(storage|store ?room|stock ?room|warehouse|sklad|склад)\b/i.test(name.trim());
}
export type Item = { id: string; kitchenId: string; kitchenName: string; name: string; category: string; unit: string; minStock: number; archived: number };
// in/out = handed from the storage room to a kitchen; `reason` holds the other side's move id.
export type Move = {
  id: string; itemId: string; kind: "purchase" | "use" | "waste" | "count" | "in" | "out"; qty: number; costMinor: number; currency: string;
  date: string; reason: string; note: string; createdAt: string; transactionId: string | null;
  staffName: string | null; // set when a staff member logged it from the staff portal
};

export type ItemStats = Item & {
  storage: boolean;               // lives in the storage room (has stock); otherwise a kitchen item
  stock: number;                  // storage only; a kitchen uses what it is given, so it keeps no stock
  avgUnitCost: number;            // minor units per unit, from all purchases
  lastUnitCost: number | null;
  priceChangePct: number | null;  // last purchase vs average of earlier purchases
  weeklyUse: number;              // storage: given out + wasted + missing per week (28 days). Kitchen: usual use from the time between gives
  last7: number;                  // storage: given out etc. in the last 7 days. Kitchen: given in the last 7 days
  daysLeft: number | null;        // storage only: days until the stock runs out at the current pace
  // Kitchen only: every give is what the kitchen used until the next give of the same item.
  lastGiven: string | null;       // date of the last give (or direct purchase)
  lastGivenQty: number;
  usualDays: number | null;       // how long one give usually lasts (average days between gives)
  lastLasted: { qty: number; days: number } | null; // the most recent finished give: qty and how many days it lasted
  paceRatio: number | null;       // that give's pace vs the usual pace (2 = used twice as fast)
  spendMonth: number;             // purchases this month (minor)
  spendPrevMonth: number;
  wasteQtyMonth: number;
  wasteCostMonth: number;
  lossQtyMonth: number;           // unexplained: expected stock − counted stock (storage)
  lossCostMonth: number;
  lastCount: string | null;
  flags: Flag[];
  currency: string;
  moves: Move[];                  // with running stock applied (newest first)
  runStock: Map<string, number>;
  lossById: Map<string, number>;
};

export type Flag = { kind: "low" | "out" | "spike" | "price" | "loss" | "waste" | "nocount"; text: string };

const dayNum = (ts: string) => Math.floor(Date.parse(ts.slice(0, 10) + "T00:00:00Z") / 864e5);
/** Used this much faster than usual counts as overuse. */
export const FAST = 1.5;

export async function loadSupplies(companyId: string) {
  const [kitchens, items, moves] = await Promise.all([
    all<Kitchen>(`SELECT id, name FROM "SupplyKitchen" WHERE companyId = ? ORDER BY createdAt`, companyId),
    all<Item>(`SELECT i.id, i.kitchenId, k.name AS kitchenName, i.name, i.category, i.unit, i.minStock, i.archived
      FROM "SupplyItem" i JOIN "SupplyKitchen" k ON k.id = i.kitchenId WHERE i.companyId = ? ORDER BY i.name COLLATE NOCASE`, companyId),
    all<Move>(`SELECT m.id, m.itemId, m.kind, m.qty, m.costMinor, m.currency, m.date, m.reason, m.note, m.createdAt, m.transactionId,
      s.name AS staffName
      FROM "SupplyMove" m LEFT JOIN "Staff" s ON s.id = m.staffId WHERE m.companyId = ? ORDER BY m.date ASC, m.createdAt ASC`, companyId),
  ]);
  return { kitchens, items, moves };
}

/** A kitchen receives an item by a give from storage, or by buying it itself. */
const isReceive = (m: Move) => m.kind === "in" || m.kind === "purchase";

/**
 * Kitchen pace. Each give is what the kitchen used up to its next give of the same item,
 * so 2 boxes given on the 1st and again on the 8th = 2 boxes in 7 days.
 */
export function kitchenPace(moves: Move[]) {
  const gives: { day: number; date: string; qty: number }[] = [];
  for (const m of moves) {
    if (!isReceive(m) || m.qty <= 0) continue;
    const d = dayNum(m.date);
    const prev = gives[gives.length - 1];
    if (prev && prev.day === d) prev.qty += m.qty; // two gives on one day = one give
    else gives.push({ day: d, date: m.date, qty: m.qty });
  }
  const spans = gives.slice(1).map((g, i) => ({ qty: gives[i].qty, days: Math.max(1, g.day - gives[i].day) }));
  const rate = (xs: typeof spans) => {
    const d = xs.reduce((a, x) => a + x.days, 0);
    return d > 0 ? xs.reduce((a, x) => a + x.qty, 0) / d : 0;
  };
  const recent = spans.slice(-8); // usual = the last 8 gives
  const last = spans.length ? spans[spans.length - 1] : null;
  const before = spans.slice(-9, -1);
  const usualRate = before.length ? rate(before) : 0;
  const base = before.length ? before : recent;
  return {
    gives,
    lastGive: gives.length ? gives[gives.length - 1] : null,
    perDay: rate(recent),
    // Usual = the gives before the last one, so a fast last give doesn't hide in its own average.
    usualDays: base.length ? base.reduce((a, x) => a + x.days, 0) / base.length : null,
    last,
    paceRatio: last && usualRate > 0 ? last.qty / last.days / usualRate : null,
    usualDaysFor: (qty: number) => (usualRate > 0 ? qty / usualRate : null),
  };
}

/** Replays an item's movements to get stock, costs, consumption and red flags. */
export function computeItem(item: Item, moves: Move[], today: string, defaultCurrency: string): ItemStats {
  const storage = isStorage(item.kitchenName);
  const month = today.slice(0, 7);
  const prevMonth = addMonths(month, -1);
  const t = dayNum(today + "T");
  let stock = 0, buyQty = 0, buyCost = 0;
  const unitCosts: number[] = [];
  let spendMonth = 0, spendPrevMonth = 0, wasteQtyMonth = 0, lossQtyMonth = 0, wasteQtyAll = 0, outQtyAll = 0, receivedAll = 0;
  let cons28 = 0, last7 = 0, lastCount: string | null = null;
  const runStock = new Map<string, number>();
  const lossById = new Map<string, number>();
  let currency = defaultCurrency;

  for (const m of moves) {
    const age = t - dayNum(m.date);
    const inMonth = m.date.slice(0, 7) === month;
    let consumed = 0;
    if (m.kind === "purchase") {
      buyQty += m.qty; buyCost += m.costMinor; currency = m.currency;
      if (m.qty > 0 && m.costMinor > 0) unitCosts.push(m.costMinor / m.qty);
      if (inMonth) spendMonth += m.costMinor;
      if (m.date.slice(0, 7) === prevMonth) spendPrevMonth += m.costMinor;
      if (storage) stock += m.qty; else { consumed = m.qty; receivedAll += m.qty; }
    } else if (m.kind === "in") {
      // Given to this kitchen from storage: that is its usage. Not new spending.
      buyQty += m.qty; buyCost += m.costMinor;
      if (storage) stock += m.qty; else { consumed = m.qty; receivedAll += m.qty; }
    } else if (m.kind === "out" || m.kind === "use") {
      // Given out to a kitchen (older entries: "used"). Leaves storage.
      if (storage) { stock -= m.qty; consumed = m.qty; outQtyAll += m.qty; }
    } else if (m.kind === "waste") {
      wasteQtyAll += m.qty;
      if (inMonth) wasteQtyMonth += m.qty;
      if (storage) { stock -= m.qty; consumed = m.qty; } // in a kitchen it is part of what was given
    } else if (m.kind === "count" && storage) {
      const loss = stock - m.qty; // positive = went missing without being recorded
      lossById.set(m.id, loss);
      if (loss > 0) { consumed = loss; if (inMonth) lossQtyMonth += loss; }
      stock = m.qty; lastCount = m.date;
    }
    if (consumed > 0) {
      if (age >= 0 && age < 28) cons28 += consumed;
      if (age >= 0 && age < 7) last7 += consumed;
    }
    runStock.set(m.id, stock);
  }

  const avgUnitCost = buyQty > 0 ? buyCost / buyQty : 0;
  const lastUnitCost = unitCosts.length ? unitCosts[unitCosts.length - 1] : null;
  const earlier = unitCosts.slice(0, -1);
  const earlierAvg = earlier.length ? earlier.reduce((a, b) => a + b, 0) / earlier.length : null;
  const priceChangePct = lastUnitCost != null && earlierAvg ? Math.round(((lastUnitCost - earlierAvg) / earlierAvg) * 100) : null;

  const flags: Flag[] = [];
  let weeklyUse = 0, daysLeft: number | null = null;
  let lastGiven: string | null = null, lastGivenQty = 0, usualDays: number | null = null;
  let lastLasted: { qty: number; days: number } | null = null, paceRatio: number | null = null;

  if (storage) {
    weeklyUse = cons28 / 4;
    daysLeft = weeklyUse > 0 ? Math.max(0, Math.floor(stock / (weeklyUse / 7))) : null;
    if (stock <= 0) flags.push({ kind: "out", text: moves.length ? "Out of stock in storage" : "Not in storage yet: tap + Buy to add it" });
    else if (item.minStock > 0 && stock <= item.minStock) flags.push({ kind: "low", text: `Low stock: ${qtyUnit(stock, item.unit)} left (reorder below ${fmtQty(item.minStock)})` });
    else if (daysLeft != null && daysLeft <= 7) flags.push({ kind: "low", text: `Runs out in ~${daysLeft} ${daysLeft === 1 ? "day" : "days"} at the current pace` });
    if (priceChangePct != null && priceChangePct >= 10) flags.push({ kind: "price", text: `Last price ${priceChangePct}% above average` });
    if (lossQtyMonth > 0) flags.push({ kind: "loss", text: `${qtyUnit(lossQtyMonth, item.unit)} missing at stock count this month` });
    const wasteRate = outQtyAll + wasteQtyAll > 0 ? wasteQtyAll / (outQtyAll + wasteQtyAll) : 0;
    if (wasteQtyAll >= 1 && wasteRate >= 0.1) flags.push({ kind: "waste", text: `${Math.round(wasteRate * 100)}% of it is wasted in storage` });
    if (moves.length && (!lastCount || t - dayNum(lastCount) > 14)) flags.push({ kind: "nocount", text: lastCount ? "Not counted for 2+ weeks" : "Never counted" });
  } else {
    const p = kitchenPace(moves);
    weeklyUse = p.perDay * 7;
    lastGiven = p.lastGive?.date ?? null;
    lastGivenQty = p.lastGive?.qty ?? 0;
    usualDays = p.usualDays;
    lastLasted = p.last;
    paceRatio = p.paceRatio;
    if (p.last && p.paceRatio != null && p.paceRatio >= FAST) {
      const usual = p.usualDaysFor(p.last.qty);
      flags.push({ kind: "spike", text: `${qtyUnit(p.last.qty, item.unit)} lasted ${p.last.days} ${p.last.days === 1 ? "day" : "days"}${usual ? `, usually ~${Math.round(usual)} days` : ""}` });
    }
    if (priceChangePct != null && priceChangePct >= 10) flags.push({ kind: "price", text: `Last price ${priceChangePct}% above average` });
    const wasteRate = receivedAll > 0 ? wasteQtyAll / receivedAll : 0;
    if (wasteQtyAll >= 1 && wasteRate >= 0.1) flags.push({ kind: "waste", text: `${Math.round(wasteRate * 100)}% of what it gets is wasted` });
  }

  return {
    ...item, storage, stock, avgUnitCost, lastUnitCost, priceChangePct, weeklyUse, last7, daysLeft,
    lastGiven, lastGivenQty, usualDays, lastLasted, paceRatio,
    spendMonth, spendPrevMonth, wasteQtyMonth, wasteCostMonth: Math.round(wasteQtyMonth * avgUnitCost),
    lossQtyMonth, lossCostMonth: Math.round(lossQtyMonth * avgUnitCost), lastCount, flags, currency,
    moves: [...moves].reverse(), runStock, lossById,
  };
}

/** "1 bottle", "2 bottles", "3 kg" */
export function qtyUnit(n: number, unit: string) {
  const plural: Record<string, string> = { pcs: "pcs", pack: "packs", box: "boxes", roll: "rolls", bottle: "bottles", bag: "bags", can: "cans" };
  return `${fmtQty(n)} ${n === 1 ? unit : plural[unit] ?? unit}`;
}

export function fmtQty(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(Math.abs(n) < 10 ? 2 : 1).replace(/\.?0+$/, "");
}

/** Weekly consumption for the last `weeks` weeks (oldest first).
 *  Kitchen: what it was given (or bought) each week. Storage: given out, wasted and missing. */
export function weeklySeries(moves: Move[], lossById: Map<string, number>, today: string, weeks = 8, storage = false) {
  const t = dayNum(today + "T");
  const out = Array.from({ length: weeks }, () => ({ use: 0, waste: 0, loss: 0 }));
  for (const m of moves) {
    const w = Math.floor((t - dayNum(m.date)) / 7);
    if (w < 0 || w >= weeks) continue;
    const b = out[weeks - 1 - w];
    if (!storage) { if (isReceive(m)) b.use += m.qty; continue; }
    if (m.kind === "out" || m.kind === "use") b.use += m.qty;
    else if (m.kind === "waste") b.waste += m.qty;
    else if (m.kind === "count") b.loss += Math.max(0, lossById.get(m.id) ?? 0);
  }
  return out;
}
