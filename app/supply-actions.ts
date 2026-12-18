"use server";

import { revalidatePath } from "next/cache";
import { batch, dayTs, first, newId, nowTs, run } from "@/lib/db";
import { getWorkspace } from "@/lib/workspace";
import { parseAmount, toMinor } from "@/lib/money";
import { SUPPLY_UNITS, WASTE_REASONS } from "@/lib/supplies";
import type { ActionState } from "./actions";

const str = (fd: FormData, k: string) => (typeof fd.get(k) === "string" ? String(fd.get(k)).trim() : "");
const fail = (error: string): ActionState => ({ error, at: Date.now() });
const ok = (): ActionState => { revalidatePath("/", "layout"); return { ok: true, at: Date.now() }; };

export async function saveKitchenAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const ws = await getWorkspace();
  const id = str(fd, "id");
  const name = str(fd, "name");
  if (!name) return fail("Kitchen name is required.");
  if (id) await run(`UPDATE "SupplyKitchen" SET name = ? WHERE id = ? AND companyId = ?`, name, id, ws.company.id);
  else await run(`INSERT INTO "SupplyKitchen" (id, companyId, name, createdAt) VALUES (?, ?, ?, ?)`, newId(), ws.company.id, name, nowTs());
  return ok();
}

export async function saveSupplyItemAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const ws = await getWorkspace();
  const id = str(fd, "id");
  const name = str(fd, "name");
  const kitchenId = str(fd, "kitchenId");
  const picked = str(fd, "category");
  const category = (picked === "__new" ? str(fd, "newCategory") : picked).replace(/\s+/g, " ").trim();
  const unit = str(fd, "unit");
  const minStock = str(fd, "minStock") ? parseAmount(fd.get("minStock")) : 0;
  if (!name) return fail("Item name is required.");
  if (!category) return fail(picked === "__new" ? "Type a name for the new category." : "Pick a category.");
  if (category.length > 40) return fail("Category name is too long (40 characters max).");
  if (!SUPPLY_UNITS.includes(unit)) return fail("Pick a unit.");
  if (Number.isNaN(minStock)) return fail("Minimum stock must be a number.");
  if (!(await first(`SELECT id FROM "SupplyKitchen" WHERE id = ? AND companyId = ?`, kitchenId, ws.company.id))) return fail("Pick a kitchen.");
  const now = nowTs();
  if (id) {
    await run(`UPDATE "SupplyItem" SET name=?, kitchenId=?, category=?, unit=?, minStock=?, updatedAt=? WHERE id=? AND companyId=?`,
      name, kitchenId, category, unit, minStock, now, id, ws.company.id);
  } else {
    await run(`INSERT INTO "SupplyItem" (id, companyId, kitchenId, name, category, unit, minStock, archived, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      newId(), ws.company.id, kitchenId, name, category, unit, minStock, now, now);
  }
  return ok();
}

export async function archiveSupplyItemAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const ws = await getWorkspace();
  await run(`UPDATE "SupplyItem" SET archived = CASE archived WHEN 0 THEN 1 ELSE 0 END, updatedAt = ? WHERE id = ? AND companyId = ?`,
    nowTs(), str(fd, "id"), ws.company.id);
  return ok();
}

export async function recordSupplyMoveAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const ws = await getWorkspace();
  const itemId = str(fd, "itemId");
  const kind = str(fd, "kind");
  const qty = parseAmount(fd.get("qty"));
  const note = str(fd, "note");
  let ts: string;
  try { ts = dayTs(str(fd, "date")); } catch { return fail("Invalid date."); }
  if (!["purchase", "use", "waste", "count"].includes(kind)) return fail("Invalid entry.");
  if (Number.isNaN(qty) || (kind !== "count" && qty <= 0)) return fail(kind === "count" ? "Enter how many you counted." : "Quantity must be greater than 0.");
  const item = await first<{ name: string }>(`SELECT name FROM "SupplyItem" WHERE id = ? AND companyId = ?`, itemId, ws.company.id);
  if (!item) return fail("Item not found.");

  let reason = "";
  if (kind === "waste") {
    reason = str(fd, "reason");
    if (!WASTE_REASONS.includes(reason)) return fail("Pick why it was wasted.");
  }

  let currency = ws.company.defaultCurrency;
  let costMinor = 0;
  let transactionId: string | null = null;
  const moveId = newId();
  const now = nowTs();
  const stmts: [string, ...unknown[]][] = [];

  if (kind === "purchase") {
    const accountId = str(fd, "accountId");
    const cost = parseAmount(fd.get("cost"));
    if (!(cost > 0)) return fail("Enter what you paid in total.");
    if (accountId) {
      const acc = await first<{ currency: string }>(`SELECT currency FROM "Account" WHERE id = ? AND companyId = ?`, accountId, ws.company.id);
      if (!acc) return fail("Account not found.");
      currency = acc.currency;
    }
    costMinor = toMinor(cost, currency);
    if (accountId) {
      // Also record the money spent in the cash book, under the "Supplies" category if it exists.
      const cat = await first<{ id: string }>(`SELECT id FROM "Category" WHERE companyId = ? AND kind = 'expense' AND name = 'Supplies'`, ws.company.id);
      transactionId = newId();
      stmts.push([
        `INSERT INTO "Transaction" (id, companyId, accountId, categoryId, userId, type, amountMinor, currency, date, payee, note, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, 'expense', ?, ?, ?, ?, ?, ?, ?)`,
        transactionId, ws.company.id, accountId, cat?.id ?? null, ws.user.id, costMinor, currency, ts,
        str(fd, "supplier") || `Supplies: ${item.name}`, `${qty} × ${item.name}${note ? ` · ${note}` : ""}`, now, now,
      ]);
    }
  }

  stmts.push([
    `INSERT INTO "SupplyMove" (id, companyId, itemId, kind, qty, costMinor, currency, date, reason, note, transactionId, userId, createdAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    moveId, ws.company.id, itemId, kind, qty, costMinor, currency, ts, reason, note, transactionId, ws.user.id, now,
  ]);
  await batch(stmts);
  return ok();
}

/** Deletes one supply entry the admin chose. A purchase's cash-book expense is removed with it, so balances stay right. */
export async function deleteSupplyMoveAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const ws = await getWorkspace();
  const m = await first<{ transactionId: string | null }>(`SELECT transactionId FROM "SupplyMove" WHERE id = ? AND companyId = ?`, str(fd, "id"), ws.company.id);
  if (!m) return fail("Entry not found.");
  const stmts: [string, ...unknown[]][] = [[`DELETE FROM "SupplyMove" WHERE id = ? AND companyId = ?`, str(fd, "id"), ws.company.id]];
  if (m.transactionId) stmts.push([`DELETE FROM "Transaction" WHERE id = ? AND companyId = ?`, m.transactionId, ws.company.id]);
  await batch(stmts);
  return ok();
}
