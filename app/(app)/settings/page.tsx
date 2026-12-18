import Link from "next/link";
import { getWorkspace } from "@/lib/workspace";
import { switchCompanyAction } from "@/app/actions";
import { PageHeader } from "@/components/page-header";
import { CompanySettings, PasswordSettings, ProfileSettings, RatesSettings } from "@/components/forms";
import { getAccounts } from "@/lib/finance";
import { getRates } from "@/lib/rates";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const ws = await getWorkspace();
  const base = ws.company.defaultCurrency;
  const [{ rates, saved }, accounts] = await Promise.all([getRates(ws.company.id, base), getAccounts(ws.company.id)]);
  const others = [...new Set(["USD", ...accounts.map((a) => a.currency), ...Object.keys(rates)])].filter((c) => c !== base);
  return (
    <>
      <PageHeader title="Settings" subtitle="Workspace and profile" />
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-5 sm:p-6">
          <h2 className="mb-4 font-semibold">Workspace</h2>
          <CompanySettings key={ws.company.id} name={ws.company.name} currency={ws.company.defaultCurrency} />
        </section>
        <section className="card p-5 sm:p-6">
          <h2 className="mb-4 font-semibold">Currency rates</h2>
          <RatesSettings key={ws.company.id} base={base} saved={saved} rows={others.map((c) => ({ currency: c, rate: rates[c] ?? null }))} />
        </section>
        <section className="card p-5 sm:p-6">
          <h2 className="mb-4 font-semibold">Profile</h2>
          <ProfileSettings name={ws.user.name} email={ws.user.email} />
        </section>
        <section className="card p-5 sm:p-6">
          <h2 className="mb-4 font-semibold">Password</h2>
          <PasswordSettings />
        </section>
        <section className="card p-5 sm:p-6">
          <h2 className="mb-4 font-semibold">More</h2>
          <div className="flex flex-col gap-2">
            <Link href="/accounts" className="btn-ghost justify-start">Accounts</Link>
            <Link href="/categories" className="btn-ghost justify-start">Categories</Link>
            <Link href="/onboarding" className="btn-ghost justify-start">+ New workspace</Link>
            {ws.companies.length > 1 && <p className="text-xs text-muted">Switch workspace from the sidebar on desktop, or below.</p>}
            {ws.companies.length > 1 && <SwitchList ws={ws} />}
            <form action="/api/logout" method="post"><button className="btn-danger w-full">Sign out</button></form>
          </div>
        </section>
      </div>
    </>
  );
}

function SwitchList({ ws }: { ws: Awaited<ReturnType<typeof getWorkspace>> }) {
  return (
    <div className="flex flex-col gap-1.5">
      {ws.companies.map((c) => (
        <form key={c.id} action={switchCompanyAction}>
          <input type="hidden" name="companyId" value={c.id} />
          <button className={`btn-ghost w-full justify-between ${c.id === ws.company.id ? "border-brand" : ""}`}>
            {c.name} · {c.defaultCurrency}{c.id === ws.company.id && <span className="text-xs text-brand">current</span>}
          </button>
        </form>
      ))}
    </div>
  );
}
