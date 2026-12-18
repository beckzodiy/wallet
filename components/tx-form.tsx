"use client";

import { useState } from "react";
import { deleteTransactionAction, saveTransactionAction } from "@/app/actions";
import { ConfirmAction, Field, FormDialog } from "./ui";

export type Opt = { id: string; name: string; currency?: string; kind?: string };
export type TxInit = {
  id: string; type: "income" | "expense"; amount: string; date: string; accountId: string;
  categoryId: string | null; payee: string; note: string;
};

function Fields({ accounts, categories, today, init }: { accounts: Opt[]; categories: Opt[]; today: string; init?: TxInit }) {
  const [type, setType] = useState<"income" | "expense">(init?.type ?? "expense");
  const [accountId, setAccountId] = useState(init?.accountId ?? accounts[0]?.id ?? "");
  const currency = accounts.find((a) => a.id === accountId)?.currency ?? "";
  const cats = categories.filter((c) => c.kind === type);
  return (
    <>
      {init && <input type="hidden" name="id" value={init.id} />}
      <input type="hidden" name="type" value={type} />
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface-2 p-1">
        {(["expense", "income"] as const).map((t) => (
          <button key={t} type="button" onClick={() => setType(t)}
            className={`rounded-lg py-2 text-sm font-semibold capitalize transition ${type === t ? `bg-surface shadow-sm ${t === "income" ? "text-pos" : "text-neg"}` : "text-muted"}`}>
            {t}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-[1fr_auto] items-end gap-2">
        <Field label="Amount">
          <input name="amount" inputMode="decimal" autoComplete="off" required placeholder="0.00" defaultValue={init?.amount}
            className="input num text-lg font-semibold" autoFocus={!init} />
        </Field>
        <span className="mb-3 text-sm font-semibold text-muted">{currency}</span>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Account">
          <select name="accountId" className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)} required>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} · {a.currency}</option>)}
          </select>
        </Field>
        <Field label="Date">
          <input type="date" name="date" className="input" defaultValue={init?.date ?? today} required />
        </Field>
      </div>
      <Field label="Category">
        <select name="categoryId" className="input" defaultValue={init?.categoryId ?? ""} key={type}>
          <option value="">— None —</option>
          {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </Field>
      <Field label={type === "income" ? "From (payer)" : "To (payee)"}>
        <input name="payee" className="input" defaultValue={init?.payee} placeholder="Optional" />
      </Field>
      <Field label="Note">
        <input name="note" className="input" defaultValue={init?.note} placeholder="Optional" />
      </Field>
    </>
  );
}

export function AddTransactionButton(p: { accounts: Opt[]; categories: Opt[]; today: string; label?: string; className?: string }) {
  if (p.accounts.length === 0) return <a href="/accounts" className="btn-ghost">Add an account first</a>;
  return (
    <FormDialog title="New transaction" action={saveTransactionAction} submitLabel="Add" triggerClassName={p.className ?? "btn-primary"}
      trigger={<><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 5v14M5 12h14" /></svg>{p.label ?? "Add transaction"}</>}>
      <Fields accounts={p.accounts} categories={p.categories} today={p.today} />
    </FormDialog>
  );
}

export function EditTransactionButton(p: { accounts: Opt[]; categories: Opt[]; today: string; init: TxInit }) {
  return (
    <FormDialog title="Edit transaction" action={saveTransactionAction} ariaLabel="Edit"
      triggerClassName="rounded-lg p-1.5 text-faint hover:bg-surface-2 hover:text-ink"
      trigger={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4z" /></svg>}
      footer={<ConfirmAction action={deleteTransactionAction} fields={{ id: p.init.id }} confirmText="Delete this transaction?" className="btn-danger px-3">Delete</ConfirmAction>}>
      <Fields accounts={p.accounts} categories={p.categories} today={p.today} init={p.init} />
    </FormDialog>
  );
}
