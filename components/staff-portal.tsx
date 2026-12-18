"use client";

import { useEffect, useState } from "react";
import { staffLoginAction } from "@/app/staff-actions";
import { ErrorText, SubmitButton, useFormAction } from "./ui";

export function StaffLoginForm() {
  const [state, onSubmit, pending] = useFormAction(staffLoginAction);
  return (
    <form onSubmit={onSubmit} className="card space-y-4 p-6">
      <label className="block"><span className="label">Username</span>
        <input name="username" className="input" autoComplete="username" autoCapitalize="none" required /></label>
      <label className="block"><span className="label">Password</span>
        <input name="password" type="password" className="input" autoComplete="current-password" required /></label>
      <ErrorText state={state} />
      <SubmitButton className="btn-primary w-full" pending={pending}>Sign in</SubmitButton>
    </form>
  );
}

const keyBytes = (b64: string) => {
  const s = atob(b64.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

type Status = "loading" | "unsupported" | "ios-install" | "denied" | "off" | "on" | "working";

export function PushToggle({ vapidKey }: { vapidKey: string }) {
  const [status, setStatus] = useState<Status>("loading");
  const [err, setErr] = useState("");

  useEffect(() => {
    (async () => {
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        setStatus(ios && !standalone ? "ios-install" : "unsupported");
        return;
      }
      if (Notification.permission === "denied") return setStatus("denied");
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        // Re-send so the server always knows this device belongs to this staff member.
        fetch("/api/me/subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
        setStatus("on");
      } else setStatus("off");
    })().catch(() => setStatus("unsupported"));
  }, []);

  async function enable() {
    setErr("");
    setStatus("working");
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setStatus(perm === "denied" ? "denied" : "off");
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapidKey) }));
      const r = await fetch("/api/me/subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
      if (!r.ok) throw new Error("Server refused");
      setStatus("on");
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setStatus("off");
    }
  }

  const box = "card flex items-center gap-3 p-4";
  const bell = <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand/15 text-brand">🔔</div>;
  if (status === "loading") return null;
  if (status === "on") return <div className={box}>{bell}<p className="text-sm"><b>Notifications are on.</b> <span className="text-muted">You’ll get an alert on this device when your balance changes.</span></p></div>;
  if (status === "ios-install") return <div className={box}>{bell}<p className="text-sm"><b>Get notifications on iPhone:</b> <span className="text-muted">tap Share <span aria-hidden>⎋</span> → “Add to Home Screen”, open Wallet from your home screen and sign in again.</span></p></div>;
  if (status === "unsupported") return <div className={box}>{bell}<p className="text-sm text-muted">This browser can’t show notifications. Check this page to see updates.</p></div>;
  if (status === "denied") return <div className={box}>{bell}<p className="text-sm text-muted">Notifications are blocked. Allow them for this site in your browser settings.</p></div>;
  return (
    <div className={box}>
      {bell}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">Turn on notifications</p>
        <p className="text-xs text-muted">Get an alert when money is given or returned.</p>
        {err && <p className="mt-1 text-xs text-neg">{err}</p>}
      </div>
      <button onClick={enable} disabled={status === "working"} className="btn-primary shrink-0">{status === "working" ? "…" : "Enable"}</button>
    </div>
  );
}
