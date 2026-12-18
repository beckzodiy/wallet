"use client";

import { useState } from "react";
import {
  archiveAccountAction, changePasswordAction, deleteAccountAction, deleteCategoryAction, deleteStaffAction,
  deleteStaffEntryAction, recordStaffEntryAction, saveAccountAction, saveCategoryAction, saveStaffAction,
  saveRatesAction, updateCompanyAction, updateProfileAction,
} from "@/app/actions";
import { CURRENCIES } from "@/lib/money";
import { ColorField, ConfirmAction, ErrorText, Field, FormDialog, SubmitButton, useFormAction } from "./ui";

const Plus = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 5v14M5 12h14" /></svg>;
const Pencil = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4z" /></svg>;
const iconBtn = "rounded-lg p-1.5 text-faint hover:bg-surface-2 hover:text-ink";

/* ───── Accounts ───── */

export type AccountInit = { id: string; name: string; type: string; currency: string; color: string; opening: string; archived: boolean; txCount?: number };

export function AccountDialog({ init, defaultCurrency }: { init?: AccountInit; defaultCurrency: string }) {
  return (
    <FormDialog
      title={init ? "Edit account" : "New account"} action={saveAccountAction} submitLabel={init ? "Save" : "Create"}
      trigger={init ? <Pencil /> : <><Plus />Add account</>} triggerClassName={init ? iconBtn : "btn-primary"} ariaLabel={init ? "Edit account" : undefined}
      footer={init && (
        <div className="flex gap-2">
          <ConfirmAction action={archiveAccountAction} fields={{ id: init.id }} className="btn-ghost px-3"
            confirmText={init.archived ? "Restore this account?" : "Archive this account? It will be hidden from forms but its history is kept."}>
            {init.archived ? "Restore" : "Archive"}
          </ConfirmAction>
          <ConfirmAction action={deleteAccountAction} fields={{ id: init.id }} confirmText="Delete this account permanently?" className="btn-danger px-3">Delete</ConfirmAction>
        </div>
      )}
    >
      {init && <input type="hidden" name="id" value={init.id} />}
      <Field label="Name"><input name="name" className="input" defaultValue={init?.name} placeholder="e.g. Cash register" required /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Type">
          <select name="type" className="input" defaultValue={init?.type ?? "cash"}>
            {["cash", "bank", "card", "savings", "other"].map((t) => <option key={t} value={t} className="capitalize">{t[0].toUpperCase() + t.slice(1)}</option>)}
          </select>
        </Field>
        <Field label="Currency" hint={init && (init.txCount ?? 0) > 0 ? "Fixed once the account has transactions." : undefined}>
          <select name="currency" className="input" defaultValue={init?.currency ?? defaultCurrency} disabled={!!init && (init.txCount ?? 0) > 0}>
            {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Opening balance" hint="Money already in the account before you started tracking.">
        <input name="openingBalance" className="input num" inputMode="decimal" defaultValue={init?.opening ?? "0"} />
      </Field>
      <ColorField name="color" defaultValue={init?.color ?? "#3ee0a2"} />
    </FormDialog>
  );
}

/* ───── Categories ───── */

export function CategoryDialog({ init }: { init?: { id: string; name: string; kind: string; color: string; txCount: number } }) {
  return (
    <FormDialog
      title={init ? "Edit category" : "New category"} action={saveCategoryAction} submitLabel={init ? "Save" : "Create"}
      trigger={init ? <Pencil /> : <><Plus />Add category</>} triggerClassName={init ? iconBtn : "btn-primary"} ariaLabel={init ? "Edit category" : undefined}
      footer={init && (
        <ConfirmAction action={deleteCategoryAction} fields={{ id: init.id }} className="btn-danger px-3"
          confirmText={init.txCount ? `Delete this category? ${init.txCount} transactions will become uncategorized.` : "Delete this category?"}>
          Delete
        </ConfirmAction>
      )}
    >
      {init && <input type="hidden" name="id" value={init.id} />}
      <Field label="Name"><input name="name" className="input" defaultValue={init?.name} required /></Field>
      <Field label="Type">
        <select name="kind" className="input" defaultValue={init?.kind ?? "expense"}>
          <option value="expense">Expense</option><option value="income">Income</option>
        </select>
      </Field>
      <ColorField name="color" defaultValue={init?.color ?? "#64748b"} />
    </FormDialog>
  );
}

/* ───── Staff ───── */

export type StaffInit = { id: string; name: string; role: string; phone: string; note: string };

export function StaffDialog({ init, hasBalance }: { init?: StaffInit; hasBalance?: boolean }) {
  return (
    <FormDialog
      title={init ? "Edit staff member" : "New staff member"} action={saveStaffAction} submitLabel={init ? "Save" : "Add"}
      trigger={init ? <><Pencil />Edit</> : <><Plus />Add staff</>} triggerClassName={init ? "btn-ghost" : "btn-primary"}
      footer={init && (
        <ConfirmAction action={deleteStaffAction} fields={{ id: init.id, confirm: "yes" }} className="btn-danger px-3"
          confirmText={hasBalance
            ? `${init.name} still has an open balance. Delete anyway? Their ledger will be erased (cash-book entries stay).`
            : `Delete ${init.name} and their ledger? Cash-book entries stay.`}>
          Delete
        </ConfirmAction>
      )}
    >
      {init && <input type="hidden" name="id" value={init.id} />}
      <Field label="Name"><input name="name" className="input" defaultValue={init?.name} required /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Role"><input name="role" className="input" defaultValue={init?.role ?? "Staff"} list="roles" /></Field>
        <Field label="Phone"><input name="phone" className="input" type="tel" defaultValue={init?.phone} /></Field>
      </div>
      <datalist id="roles">{["Staff", "Manager", "Chef", "Cook", "Waiter", "Barman", "Cashier", "Cleaner", "Driver", "Builder"].map((r) => <option key={r} value={r} />)}</datalist>
      <Field label="Note"><input name="note" className="input" defaultValue={init?.note} /></Field>
    </FormDialog>
  );
}

export function StaffEntryDialog({ staffId, staffName, type, accounts, defaultCurrency, today }: {
  staffId: string; staffName: string; type: "give" | "return"; accounts: { id: string; name: string; currency: string }[]; defaultCurrency: string; today: string;
}) {
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const cur = accounts.find((a) => a.id === accountId)?.currency;
  const give = type === "give";
  return (
    <FormDialog
      title={give ? `Give money to ${staffName}` : `${staffName} returns money`} action={recordStaffEntryAction}
      submitLabel={give ? "Record payment" : "Record return"}
      trigger={give ? "↑ Give money" : "↓ Money returned"} triggerClassName={give ? "btn-primary" : "btn-ghost"}
    >
      <input type="hidden" name="staffId" value={staffId} />
      <input type="hidden" name="type" value={type} />
      <p className="-mt-2 text-sm text-muted">
        {give ? "Advance, salary or money for purchases. Increases what they owe you." : "Money paid back or receipts for purchases. Reduces what they owe you."}
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Amount"><input name="amount" inputMode="decimal" className="input num text-lg font-semibold" placeholder="0.00" required autoFocus /></Field>
        <Field label="Date"><input type="date" name="date" className="input" defaultValue={today} required /></Field>
      </div>
      <Field label={give ? "Paid from account" : "Returned into account"} hint={accountId ? "Also recorded in the cash book." : "Only recorded in the staff ledger."}>
        <select name="accountId" className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} · {a.currency}</option>)}
          <option value="">No account (ledger only)</option>
        </select>
      </Field>
      {!accountId && (
        <Field label="Currency">
          <select name="currency" className="input" defaultValue={defaultCurrency}>
            {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
          </select>
        </Field>
      )}
      {cur && <input type="hidden" name="currency" value={cur} />}
      <Field label="Note"><input name="note" className="input" placeholder="e.g. salary November, groceries" /></Field>
    </FormDialog>
  );
}

export function DeleteStaffEntry({ id }: { id: string }) {
  return (
    <ConfirmAction action={deleteStaffEntryAction} fields={{ id }} className={iconBtn}
      confirmText="Delete this entry? The matching cash-book transaction is removed too.">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" /></svg>
    </ConfirmAction>
  );
}

/* ───── Settings ───── */

function InlineForm({ action, children, button }: { action: typeof updateCompanyAction; children: React.ReactNode; button: string }) {
  const [state, onSubmit, pending] = useFormAction(action);
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {children}
      <ErrorText state={state} />
      <div className="flex items-center gap-3">
        <SubmitButton pending={pending}>{button}</SubmitButton>
        {state?.ok && <span className="text-sm text-pos">Saved ✓</span>}
      </div>
    </form>
  );
}

export function CompanySettings({ name, currency }: { name: string; currency: string }) {
  return (
    <InlineForm action={updateCompanyAction} button="Save workspace">
      <Field label="Workspace name"><input name="name" className="input" defaultValue={name} required /></Field>
      <Field label="Default currency" hint="Used for new accounts and as the dashboard's main currency.">
        <select name="currency" className="input" defaultValue={currency}>
          {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
        </select>
      </Field>
    </InlineForm>
  );
}

export function RatesSettings({ base, rows, saved }: { base: string; rows: { currency: string; rate: number | null }[]; saved: boolean }) {
  return (
    <InlineForm action={saveRatesAction} button="Save rates">
      <p className="text-sm text-muted">How much one unit is worth in {base}. Totals use these to show everything in {base}.</p>
      {rows.map((r) => (
        <Field key={r.currency} label={`1 ${r.currency} =`}>
          <div className="flex items-center gap-2">
            <input name={`rate_${r.currency}`} className="input num" inputMode="decimal" defaultValue={r.rate ?? ""} placeholder="e.g. 3.5" />
            <span className="text-sm font-semibold text-muted">{base}</span>
          </div>
        </Field>
      ))}
      {!saved && <p className="text-xs text-warn">Using the default rate for now. Saving needs a one-time database update.</p>}
    </InlineForm>
  );
}

export function ProfileSettings({ name, email }: { name: string; email: string }) {
  return (
    <InlineForm action={updateProfileAction} button="Save profile">
      <Field label="Name"><input name="name" className="input" defaultValue={name} required /></Field>
      <Field label="Email"><input className="input opacity-60" value={email} disabled /></Field>
    </InlineForm>
  );
}

export function PasswordSettings() {
  return (
    <InlineForm action={changePasswordAction} button="Change password">
      <Field label="Current password"><input name="current" type="password" className="input" autoComplete="current-password" required /></Field>
      <Field label="New password"><input name="next" type="password" className="input" autoComplete="new-password" minLength={8} required /></Field>
    </InlineForm>
  );
}
