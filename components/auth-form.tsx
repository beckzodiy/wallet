"use client";

import Link from "next/link";
import { loginAction, registerAction } from "@/app/actions";
import { ErrorText, SubmitButton, useFormAction } from "./ui";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const [state, onSubmit, pending] = useFormAction(mode === "login" ? loginAction : registerAction);
  const isLogin = mode === "login";
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <Logo />
          <h1 className="mt-5 text-2xl font-bold tracking-tight">{isLogin ? "Welcome back" : "Create your account"}</h1>
          <p className="mt-1 text-sm text-muted">{isLogin ? "Sign in to your wallet" : "Track cash, accounts and staff in one place"}</p>
        </div>
        <form onSubmit={onSubmit} className="card space-y-4 p-6">
          {!isLogin && (
            <label className="block"><span className="label">Name</span>
              <input name="name" className="input" autoComplete="name" required /></label>
          )}
          <label className="block"><span className="label">{isLogin ? "Email or admin username" : "Email"}</span>
            <input name="email" type={isLogin ? "text" : "email"} inputMode="email" autoCapitalize="none" spellCheck={false} className="input" autoComplete={isLogin ? "username" : "email"} required /></label>
          <label className="block"><span className="label">Password</span>
            <input name="password" type="password" className="input" autoComplete={isLogin ? "current-password" : "new-password"} minLength={isLogin ? undefined : 8} required /></label>
          <ErrorText state={state} />
          <SubmitButton className="btn-primary w-full" pending={pending}>{isLogin ? "Sign in" : "Create account"}</SubmitButton>
        </form>
        <p className="mt-6 text-center text-sm text-muted">
          {isLogin ? "Don't have an account? " : "Already have an account? "}
          <Link href={isLogin ? "/register" : "/login"} className="font-semibold text-brand hover:underline">
            {isLogin ? "Sign up" : "Sign in"}
          </Link>
        </p>
      </div>
    </main>
  );
}

export function Logo({ size = 44 }: { size?: number }) {
  return (
    <div className="grid place-items-center rounded-[22%] bg-gradient-to-b from-[#2997ff] to-[#0062cc] text-white shadow-md shadow-brand/25" style={{ width: size, height: size }}>
      <svg width={size * 0.5} height={size * 0.5} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5" /><path d="M16 14h.01" />
      </svg>
    </div>
  );
}
