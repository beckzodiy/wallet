"use client";

import { useEffect, useState } from "react";
import { revokeStaffLoginAction, setStaffKitchensAction, setStaffLoginAction } from "@/app/staff-actions";
import { ConfirmAction, ErrorText, SubmitButton, useFormAction } from "./ui";

const suggest = (name: string) => name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "").slice(0, 24) || "staff";
const randomPw = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join("");

export function PortalAccess({ staffId, staffName, username }: { staffId: string; staffName: string; username: string | null }) {
  const [state, onSubmit, pending] = useFormAction(setStaffLoginAction);
  const [editing, setEditing] = useState(!username);
  const [pw, setPw] = useState("");
  const [user, setUser] = useState(username ?? suggest(staffName));
  const [saved, setSaved] = useState<{ u: string; p: string } | null>(null);
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  useEffect(() => { if (state?.ok) { setSaved({ u: user, p: pw }); setEditing(false); } }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  const shareText = saved ? `Wallet staff login\n${origin}/me/login\nUsername: ${saved.u}\nPassword: ${saved.p}` : "";

  return (
    <section className="card mb-4 p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Staff portal access</h2>
          <p className="text-xs text-muted">
            {username ? <>Can sign in as <b className="text-ink">{username}</b> at <span className="text-ink">/me/login</span> to see their balance.</> : `Let ${staffName} sign in and see what they owe or are owed.`}
          </p>
        </div>
        {username && !editing && (
          <div className="flex shrink-0 gap-2">
            <button className="btn-ghost px-3" onClick={() => { setEditing(true); setPw(""); }}>Reset password</button>
            <ConfirmAction action={revokeStaffLoginAction} fields={{ staffId }} className="btn-danger px-3"
              confirmText={`Remove ${staffName}'s login? Their ledger stays.`}>Remove</ConfirmAction>
          </div>
        )}
      </div>

      {saved && !editing && (
        <div className="rounded-xl border border-brand/40 bg-brand/5 p-3 text-sm">
          <p className="mb-2 font-medium">Send these details to {staffName}:</p>
          <pre className="whitespace-pre-wrap rounded-lg bg-surface p-2 font-mono text-xs">{shareText}</pre>
          <div className="mt-2 flex gap-2">
            <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => navigator.clipboard.writeText(shareText)}>Copy</button>
            <a className="btn-ghost px-3 py-1.5 text-xs" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}>Send via WhatsApp</a>
          </div>
          <p className="mt-2 text-xs text-muted">The password is shown only once.</p>
        </div>
      )}

      {editing && (
        <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <input type="hidden" name="staffId" value={staffId} />
          <label className="block"><span className="label">Username</span>
            <input name="username" className="input" value={user} onChange={(e) => setUser(e.target.value.toLowerCase())} autoCapitalize="none" required /></label>
          <label className="block"><span className="label">Password</span>
            <div className="flex gap-2">
              <input name="password" className="input font-mono" value={pw} onChange={(e) => setPw(e.target.value)} minLength={6} required autoComplete="new-password" />
              <button type="button" className="btn-ghost px-3" onClick={() => setPw(randomPw())} title="Generate">🎲</button>
            </div></label>
          <div className="flex gap-2">
            {username && <button type="button" className="btn-ghost" onClick={() => setEditing(false)}>Cancel</button>}
            <SubmitButton pending={pending}>{username ? "Save" : "Create login"}</SubmitButton>
          </div>
          <div className="sm:col-span-3"><ErrorText state={state} /></div>
        </form>
      )}
    </section>
  );
}

export function StaffKitchenAccess({ staffId, staffName, kitchens, assigned }: { staffId: string; staffName: string; kitchens: { id: string; name: string }[]; assigned: string[] }) {
  const [state, onSubmit, pending] = useFormAction(setStaffKitchensAction);
  const [sel, setSel] = useState(new Set(assigned));
  const dirty = sel.size !== assigned.length || assigned.some((k) => !sel.has(k));
  return (
    <section className="card mb-4 p-5">
      <h2 className="font-semibold">Supplies logging</h2>
      <p className="mb-3 text-xs text-muted">{staffName} can log usage, waste and stock counts for these kitchens from their login. They can&apos;t see stock levels or costs.</p>
      {kitchens.length === 0 ? <p className="text-sm text-muted">No kitchens yet. Add one in Supplies first.</p> : (
        <form onSubmit={onSubmit} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="staffId" value={staffId} />
          {kitchens.map((k) => (
            <label key={k.id} className={`chip cursor-pointer border px-3 py-1.5 text-sm ${sel.has(k.id) ? "border-brand bg-brand/10 text-ink" : "border-line text-muted"}`}>
              <input type="checkbox" name="kitchenId" value={k.id} className="sr-only" checked={sel.has(k.id)}
                onChange={(e) => { const n = new Set(sel); if (e.target.checked) n.add(k.id); else n.delete(k.id); setSel(n); }} />
              {sel.has(k.id) ? "✓ " : ""}{k.name}
            </label>
          ))}
          <SubmitButton pending={pending} className={dirty ? "btn-primary ml-auto" : "btn-ghost ml-auto"}>{state?.ok && !dirty ? "Saved" : "Save"}</SubmitButton>
          <div className="w-full"><ErrorText state={state} /></div>
        </form>
      )}
    </section>
  );
}
