"use client";

import { startTransition, useActionState, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { ActionState } from "@/app/actions";

type Action = (s: ActionState, fd: FormData) => Promise<ActionState>;

/**
 * Like useActionState, but submits via onSubmit so React does NOT reset the form.
 * (With <form action>, React 19 clears every field after submit, which wipes input on validation errors.)
 */
export function useFormAction(action: Action) {
  const [state, dispatch, pending] = useActionState(action, undefined);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => dispatch(fd));
  };
  return [state, onSubmit, pending] as const;
}

export function SubmitButton({ children, className = "btn-primary", pendingText, pending: p }: { children: ReactNode; className?: string; pendingText?: string; pending?: boolean }) {
  const status = useFormStatus();
  const pending = p ?? status.pending;
  return (
    <button type="submit" className={className} disabled={pending}>
      {pending && <Spinner />}
      {pending && pendingText ? pendingText : children}
    </button>
  );
}

export function Spinner() {
  return <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden />;
}

export function ErrorText({ state }: { state: ActionState }) {
  if (!state?.error) return null;
  return <p role="alert" className="rounded-xl bg-neg/10 px-3 py-2 text-sm text-neg">{state.error}</p>;
}

/** A button that opens a modal with a form posting to a server action. Closes on success. */
export function FormDialog({
  trigger, triggerClassName = "btn-primary", title, action, children, submitLabel = "Save", footer, ariaLabel, submitDisabled,
}: {
  trigger: ReactNode; triggerClassName?: string; title: string; action: Action;
  children: ReactNode | ((close: () => void) => ReactNode); submitLabel?: string; footer?: ReactNode; ariaLabel?: string; submitDisabled?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [state, onSubmit, pending] = useFormAction(action);
  const formId = useId();
  const [key, setKey] = useState(0);
  const lastOk = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (state?.ok && state.at !== lastOk.current) {
      lastOk.current = state.at;
      ref.current?.close();
      setKey((k) => k + 1); // fresh form next time
    }
  }, [state]);

  const close = () => ref.current?.close();

  return (
    <>
      <button type="button" className={triggerClassName} aria-label={ariaLabel} onClick={() => ref.current?.showModal()}>
        {trigger}
      </button>
      <dialog
        ref={ref}
        className="m-auto w-[min(32rem,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] rounded-[22px] border-0 bg-surface p-0 text-ink"
        onClick={(e) => { if (e.target === ref.current) close(); }}
      >
        <div className="flex flex-col gap-4 p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">{title}</h2>
            <button type="button" onClick={close} className="rounded-lg p-1.5 text-muted hover:bg-surface-2" aria-label="Close">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6 6 18M6 6l12 12" /></svg>
            </button>
          </div>
          <form id={formId} key={key} ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-4">
            {typeof children === "function" ? children(close) : children}
            {state?.ok ? null : <ErrorText state={state} />}
          </form>
          {/* Footer lives outside the form so it can hold its own forms (e.g. Delete). */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <div>{footer}</div>
            <div className="flex gap-2">
              <button type="button" className="btn-ghost" onClick={close}>Cancel</button>
              <button type="submit" form={formId} className="btn-primary" disabled={pending || submitDisabled}>
                {pending && <Spinner />}{submitLabel}
              </button>
            </div>
          </div>
        </div>
      </dialog>
    </>
  );
}

/** Small inline form that runs an action after confirm(). Shows the error (if any) as an alert. */
export function ConfirmAction({
  action, fields, confirmText, children, className = "btn-danger",
}: {
  action: Action; fields: Record<string, string>; confirmText: string; children: ReactNode; className?: string;
}) {
  const [state, submit, pending] = useFormAction(action);
  const seen = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (state?.error && state.at !== seen.current) {
      seen.current = state.at;
      alert(state.error);
    }
  }, [state]);
  return (
    <form onSubmit={(e) => { if (!confirm(confirmText)) { e.preventDefault(); return; } submit(e); }}>
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <SubmitButton className={className} pending={pending}>{children}</SubmitButton>
    </form>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-faint">{hint}</span>}
    </label>
  );
}

export function ColorField({ name, defaultValue }: { name: string; defaultValue: string }) {
  const palette = ["#3ee0a2", "#34d399", "#2dd4bf", "#38bdf8", "#7aa2ff", "#a78bfa", "#c084fc", "#fb7185", "#f07167", "#ef4444", "#fb923c", "#fbbf24", "#d4b36a", "#a3e635", "#94a3b8", "#64748b"];
  const [v, setV] = useState(defaultValue);
  return (
    <div>
      <span className="label">Color</span>
      <input type="hidden" name={name} value={v} />
      <div className="flex flex-wrap gap-2">
        {palette.map((c) => (
          <button
            key={c} type="button" onClick={() => setV(c)} aria-label={c}
            className={`h-7 w-7 rounded-full ring-offset-2 ring-offset-surface transition ${v === c ? "ring-2 ring-ink" : ""}`}
            style={{ background: c }}
          />
        ))}
      </div>
    </div>
  );
}

export function TypeToggle({ name, defaultValue, options }: { name: string; defaultValue: string; options: { value: string; label: string; tone: "pos" | "neg" }[] }) {
  const [v, setV] = useState(defaultValue);
  return (
    <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface-2 p-1">
      <input type="hidden" name={name} value={v} />
      {options.map((o) => (
        <button
          key={o.value} type="button" onClick={() => setV(o.value)}
          className={`rounded-lg py-2 text-sm font-semibold transition ${v === o.value ? (o.tone === "pos" ? "bg-surface text-pos shadow-sm" : "bg-surface text-neg shadow-sm") : "text-muted"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
