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
  stock: number;
  avgUnitCost: number;            // minor units per unit, from all purchases
  lastUnitCost: number | null;
  priceChangePct: number | null;  // last purchase vs average of earlier purchases
  weeklyUse: number;              // avg consumption (use + waste + unexplained loss) per week over last 28 days
  last7: number;                  // consumption last 7 days
  daysLeft: number | null;
  spendMonth: number;             // purchases this month (minor)
  spendPrevMonth: number;
  wasteQtyMonth: number;
  wasteCostMonth: number;
  lossQtyMonth: number;           // unexplained: expected stock − counted stock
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

/** Replays an item's movements to get stock, costs, consumption and red flags. */
export function computeItem(item: Item, moves: Move[], today: string, defaultCurrency: string): ItemStats {
  const month = today.slice(0, 7);
  const prevMonth = addMonths(month, -1);
  const t = dayNum(today + "T");
  let stock = 0, buyQty = 0, buyCost = 0;
  const unitCosts: number[] = [];
  let spendMonth = 0, spendPrevMonth = 0, wasteQtyMonth = 0, lossQtyMonth = 0, wasteQtyAll = 0, useQtyAll = 0;
  let cons28 = 0, last7 = 0, lastCount: string | null = null;
  const runStock = new Map<string, number>();
  const lossById = new Map<string, number>();
  let currency = defaultCurrency;

  for (const m of moves) {
    const age = t - dayNum(m.date);
    const inMonth = m.date.slice(0, 7) === month;
    let consumed = 0;
    if (m.kind === "purchase") {
      stock += m.qty; buyQty += m.qty; buyCost += m.costMinor; currency = m.currency;
      if (m.qty > 0 && m.costMinor > 0) unitCosts.push(m.costMinor / m.qty);
      if (inMonth) spendMonth += m.costMinor;
      if (m.date.slice(0, 7) === prevMonth) spendPrevMonth += m.costMinor;
    } else if (m.kind === "in") {
      // Received from storage: adds stock at storage's cost, but is not new spending.
      stock += m.qty; buyQty += m.qty; buyCost += m.costMinor;
    } else if (m.kind === "out") {
      // Given out to a kitchen: leaves storage, but is not usage.
      stock -= m.qty;
    } else if (m.kind === "use") {
      stock -= m.qty; consumed = m.qty; useQtyAll += m.qty;
    } else if (m.kind === "waste") {
      stock -= m.qty; consumed = m.qty; wasteQtyAll += m.qty;
      if (inMonth) wasteQtyMonth += m.qty;
    } else if (m.kind === "count") {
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
  const weeklyUse = cons28 / 4;
  const daysLeft = weeklyUse > 0 ? Math.max(0, Math.floor(stock / (weeklyUse / 7))) : null;
  const prev3wWeekly = (cons28 - last7) / 3;

  const flags: Flag[] = [];
  if (stock <= 0 && moves.length) flags.push({ kind: "out", text: "Out of stock" });
  else if (item.minStock > 0 && stock <= item.minStock) flags.push({ kind: "low", text: `Low stock: ${qtyUnit(stock, item.unit)} left (reorder below ${fmtQty(item.minStock)})` });
  if (prev3wWeekly > 0 && last7 > prev3wWeekly * 1.5 && last7 - prev3wWeekly >= 1)
    flags.push({ kind: "spike", text: `Usage up ${Math.round((last7 / prev3wWeekly - 1) * 100)}% this week (${qtyUnit(last7, item.unit)} vs ~${fmtQty(prev3wWeekly)} a week)` });
  if (priceChangePct != null && priceChangePct >= 10) flags.push({ kind: "price", text: `Last price ${priceChangePct}% above average` });
  if (lossQtyMonth > 0) flags.push({ kind: "loss", text: `${qtyUnit(lossQtyMonth, item.unit)} missing at stock count this month` });
  const wasteRate = useQtyAll + wasteQtyAll > 0 ? wasteQtyAll / (useQtyAll + wasteQtyAll) : 0;
  if (wasteQtyAll >= 1 && wasteRate >= 0.1) flags.push({ kind: "waste", text: `${Math.round(wasteRate * 100)}% of usage is wasted` });
  if (moves.length && (!lastCount || t - dayNum(lastCount) > 14)) flags.push({ kind: "nocount", text: lastCount ? "Not counted for 2+ weeks" : "Never counted" });

  return {
    ...item, stock, avgUnitCost, lastUnitCost, priceChangePct, weeklyUse, last7, daysLeft,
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

/** Weekly consumption for the last `weeks` weeks (oldest first). */
export function weeklySeries(moves: Move[], lossById: Map<string, number>, today: string, weeks = 8) {
  const t = dayNum(today + "T");
  const out = Array.from({ length: weeks }, () => ({ use: 0, waste: 0, loss: 0 }));
  for (const m of moves) {
    const w = Math.floor((t - dayNum(m.date)) / 7);
    if (w < 0 || w >= weeks) continue;
    const b = out[weeks - 1 - w];
    if (m.kind === "use") b.use += m.qty;
    else if (m.kind === "waste") b.waste += m.qty;
    else if (m.kind === "count") b.loss += Math.max(0, lossById.get(m.id) ?? 0);
  }
  return out;
}
