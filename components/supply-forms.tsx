"use client";

import { useState } from "react";
import {
  archiveSupplyItemAction, deleteSupplyMoveAction, giveFromStorageAction, recordSupplyMoveAction, saveKitchenAction, saveSupplyItemAction,
} from "@/app/supply-actions";
import { staffDeleteSupplyAction, staffRecordSupplyAction } from "@/app/staff-actions";
import { ConfirmAction, Field, FormDialog } from "./ui";

// Kept in sync with lib/supplies.ts (that file is server-only).
const CATEGORIES = ["Cleaning", "Disposables", "Paper & tissue", "Dishwashing", "Kitchen tools", "Gas & fuel", "Packaging", "Other"];
const UNITS = ["pcs", "pack", "box", "roll", "bottle", "kg", "g", "L", "ml", "bag", "can"];
const REASONS = ["Expired", "Spoiled", "Damaged / broken", "Spilled", "Over-used", "Wrong order", "Other"];

// Pick a category, or choose "+ New category…" and type your own.
function CategoryField({ options, initial }: { options: string[]; initial: string }) {
  const [value, setValue] = useState(initial);
  return (
    <Field label="Category">
      <select name="category" className="input" value={value} onChange={(e) => setValue(e.target.value)}>
        {options.map((c) => <option key={c}>{c}</option>)}
        <option value="__new">+ New category…</option>
      </select>
      {value === "__new" && (
        <input name="newCategory" className="input mt-2" placeholder="e.g. Napkins, Coffee" maxLength={40} autoFocus required />
      )}
    </Field>
  );
}

const Plus = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 5v14M5 12h14" /></svg>;

export function KitchenDialog({ init }: { init?: { id: string; name: string } }) {
  return (
    <FormDialog title={init ? "Rename" : "New kitchen or storage room"} action={saveKitchenAction} submitLabel={init ? "Save" : "Add"}
      trigger={init ? "Rename" : <><Plus />Location</>} triggerClassName={init ? "text-xs font-medium text-muted hover:text-ink" : "btn-ghost"}>
      {init && <input type="hidden" name="id" value={init.id} />}
      <Field label="Name" hint={init ? undefined : "Name it Storage to make it your storage room: you buy into it, keep its stock, and give items to kitchens."}>
        <input name="name" className="input" defaultValue={init?.name} placeholder="e.g. Main kitchen, Bar, Storage" required />
      </Field>
    </FormDialog>
  );
}

export type ItemInit = { id: string; name: string; kitchenId: string; category: string; unit: string; minStock: number; archived: boolean };

export function SupplyItemDialog({ kitchens, init, defaultKitchen, categories = CATEGORIES }: { kitchens: { id: string; name: string }[]; init?: ItemInit; defaultKitchen?: string; categories?: string[] }) {
  if (!init && kitchens.length === 0) return null;
  const opts = init?.category && !categories.includes(init.category) ? [...categories, init.category] : categories;
  return (
    <FormDialog title={init ? "Edit item" : "New supply item"} action={saveSupplyItemAction} submitLabel={init ? "Save" : "Add item"}
      trigger={init ? "Edit" : <><Plus />Add item</>} triggerClassName={init ? "btn-ghost" : "btn-primary"}
      footer={init && (
        <ConfirmAction action={archiveSupplyItemAction} fields={{ id: init.id }} className="btn-ghost px-3"
          confirmText={init.archived ? "Restore this item?" : "Archive this item? Its history is kept."}>{init.archived ? "Restore" : "Archive"}</ConfirmAction>
      )}>
      {init && <input type="hidden" name="id" value={init.id} />}
      <Field label="Item"><input name="name" className="input" defaultValue={init?.name} placeholder="e.g. Dish soap 5L, Gloves, Foil roll" required /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Where">
          <select name="kitchenId" className="input" defaultValue={init?.kitchenId ?? defaultKitchen ?? kitchens[0]?.id}>
            {kitchens.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
          </select>
        </Field>
        <CategoryField options={opts} initial={init?.category ?? "Cleaning"} />
        <Field label="Unit">
          <select name="unit" className="input" defaultValue={init?.unit ?? "pcs"}>
            {UNITS.map((u) => <option key={u}>{u}</option>)}
          </select>
        </Field>
        <Field label="Reorder when below" hint="Storage only: shows a low-stock alert.">
          <input name="minStock" className="input num" inputMode="decimal" defaultValue={init?.minStock ?? ""} placeholder="0" />
        </Field>
      </div>
    </FormDialog>
  );
}

const META = {
  purchase: { title: "Bought", btn: "+ Buy", cls: "btn-ghost", submit: "Save purchase", qty: "Quantity bought" },
  waste: { title: "Wasted", btn: "Waste", cls: "btn-ghost", submit: "Save waste", qty: "Quantity wasted" },
  count: { title: "Stock count", btn: "Count", cls: "btn-ghost", submit: "Save count", qty: "Counted on the shelf" },
} as const;

export function SupplyMoveDialog({ kind, item, accounts, today, compact, staff }: {
  kind: keyof typeof META; item: { id: string; name: string; unit: string; stock?: number }; accounts: { id: string; name: string; currency: string }[]; today: string; compact?: boolean;
  /** Staff portal: no purchases, and a blind count (expected stock is hidden so it can't be copied). */
  staff?: boolean;
}) {
  const m = META[kind];
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const cur = accounts.find((a) => a.id === accountId)?.currency;
  return (
    <FormDialog title={`${m.title}: ${item.name}`} action={staff ? staffRecordSupplyAction : recordSupplyMoveAction} submitLabel={m.submit}
      trigger={m.btn} triggerClassName={compact ? "rounded-lg border border-line px-2.5 py-1 text-xs font-medium hover:bg-surface-2" : m.cls}>
      <input type="hidden" name="itemId" value={item.id} />
      <input type="hidden" name="kind" value={kind} />
      {kind === "count" && staff && <p className="-mt-2 text-sm text-muted">Count what is on the shelf right now and enter the exact number.</p>}
      {kind === "count" && !staff && <p className="-mt-2 text-sm text-muted">The app expects <b className="text-ink">{item.stock} {item.unit}</b>. If the shelf has less, the difference is shown as <b>missing</b>, the waste nobody recorded.</p>}
      <div className="grid grid-cols-2 gap-3">
        <Field label={`${m.qty} (${item.unit})`}>
          <input name="qty" inputMode="decimal" className="input num text-lg font-semibold" required autoFocus placeholder="0" />
        </Field>
        <Field label="Date"><input type="date" name="date" className="input" defaultValue={today} required /></Field>
      </div>
      {kind === "purchase" && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Total paid${cur ? ` (${cur})` : ""}`}><input name="cost" inputMode="decimal" className="input num" required placeholder="0.00" /></Field>
            <Field label="Supplier"><input name="supplier" className="input" placeholder="Optional" /></Field>
          </div>
          <Field label="Paid from" hint={accountId ? "Also recorded as an expense in the cash book." : "Not recorded in the cash book."}>
            <select name="accountId" className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} · {a.currency}</option>)}
              <option value="">Don&apos;t record in cash book</option>
            </select>
          </Field>
        </>
      )}
      {kind === "waste" && (
        <Field label="Why was it wasted?">
          <select name="reason" className="input" required defaultValue="">
            <option value="" disabled>Choose a reason</option>
            {REASONS.map((r) => <option key={r}>{r}</option>)}
          </select>
        </Field>
      )}
      <Field label="Note"><input name="note" className="input" placeholder="Optional" /></Field>
    </FormDialog>
  );
}

/** Storage room → kitchen. The kitchen gets the same item (made for it if needed). */
export function GiveDialog({ item, kitchens, today, compact }: {
  item: { id: string; name: string; unit: string; stock: number }; kitchens: { id: string; name: string }[]; today: string; compact?: boolean;
}) {
  if (kitchens.length === 0) return null;
  const empty = item.stock <= 0;
  return (
    <FormDialog title={`Give to kitchen: ${item.name}`} action={giveFromStorageAction} submitLabel="Give" submitDisabled={empty}
      trigger={compact ? "Give →" : "Give to kitchen →"} triggerClassName={compact ? "rounded-lg border border-brand/40 bg-brand/10 px-2.5 py-1 text-xs font-medium text-brand hover:bg-brand/20" : "btn-primary"}>
      <input type="hidden" name="itemId" value={item.id} />
      {empty ? (
        <p role="alert" className="-mt-2 rounded-xl bg-warn/10 px-3 py-2.5 text-sm text-ink">
          <b>Storage has no {item.name} yet.</b> Record what you bought with <b>+ Buy</b> first, then give it to a kitchen.
        </p>
      ) : (
        <p className="-mt-2 text-sm text-muted">Storage has <b className="text-ink">{item.stock} {item.unit}</b>. What you give counts as the kitchen&apos;s usage. The time until its next give of this item shows how fast it was used.</p>
      )}
      <fieldset disabled={empty} className="flex flex-col gap-4 disabled:opacity-50">
        <Field label="Kitchen">
          <select name="kitchenId" className="input" required defaultValue="">
            <option value="" disabled>Choose a kitchen</option>
            {kitchens.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={`Quantity (${item.unit})`}>
            <input name="qty" inputMode="decimal" className="input num text-lg font-semibold" required autoFocus={!empty} placeholder={`max ${item.stock}`} />
          </Field>
          <Field label="Date"><input type="date" name="date" className="input" defaultValue={today} required /></Field>
        </div>
        <Field label="Note"><input name="note" className="input" placeholder="Optional, e.g. who took it" /></Field>
      </fieldset>
    </FormDialog>
  );
}

export function DeleteSupplyMove({ id, linked, transfer }: { id: string; linked: boolean; transfer?: boolean }) {
  return (
    <ConfirmAction action={deleteSupplyMoveAction} fields={{ id }} className="rounded-lg p-1.5 text-faint hover:bg-surface-2 hover:text-ink"
      confirmText={linked ? "Delete this purchase? Its cash-book expense is deleted too." : transfer ? "Undo this hand-out? It is removed from both storage and the kitchen." : "Delete this entry?"}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" /></svg>
    </ConfirmAction>
  );
}

export function StaffUndoMove({ id }: { id: string }) {
  return (
    <ConfirmAction action={staffDeleteSupplyAction} fields={{ id }} className="text-xs font-medium text-muted hover:text-ink" confirmText="Undo this entry?">
      Undo
    </ConfirmAction>
  );
}
