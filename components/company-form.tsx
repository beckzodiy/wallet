"use client";

import { createCompanyAction } from "@/app/actions";
import { CURRENCIES } from "@/lib/money";
import { ErrorText, SubmitButton, useFormAction } from "./ui";

export function CompanyForm() {
  const [state, onSubmit, pending] = useFormAction(createCompanyAction);
  return (
    <form onSubmit={onSubmit} className="card space-y-4 p-6">
      <label className="block"><span className="label">Business name</span>
        <input name="name" className="input" placeholder="e.g. Shafran Café" required /></label>
      <label className="block"><span className="label">Main currency</span>
        <select name="currency" className="input" defaultValue="AED">
          {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
        </select></label>
      <p className="text-xs text-muted">We&apos;ll create a Cash account and common categories for you.</p>
      <ErrorText state={state} />
      <SubmitButton className="btn-primary w-full" pending={pending}>Create workspace</SubmitButton>
    </form>
  );
}
