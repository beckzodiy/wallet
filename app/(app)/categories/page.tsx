import Link from "next/link";
import { getWorkspace } from "@/lib/workspace";
import { getCategories } from "@/lib/finance";
import { PageHeader } from "@/components/page-header";
import { CategoryDialog } from "@/components/forms";

export const metadata = { title: "Categories" };

export default async function CategoriesPage() {
  const ws = await getWorkspace();
  const cats = await getCategories(ws.company.id);
  const groups = [
    { kind: "expense", title: "Expense categories", items: cats.filter((c) => c.kind === "expense") },
    { kind: "income", title: "Income categories", items: cats.filter((c) => c.kind === "income") },
  ];
  return (
    <>
      <PageHeader title="Categories" subtitle="Group transactions to see where money goes">
        <CategoryDialog />
      </PageHeader>
      <div className="grid gap-4 lg:grid-cols-2">
        {groups.map((g) => (
          <section key={g.kind} className="card overflow-hidden">
            <h2 className="border-b border-line px-5 py-3.5 text-sm font-semibold">{g.title} <span className="text-faint">({g.items.length})</span></h2>
            <ul className="divide-y divide-line">
              {g.items.map((c) => (
                <li key={c.id} className="flex items-center gap-3 px-5 py-2.5">
                  <i className="h-3 w-3 shrink-0 rounded-full" style={{ background: c.color }} />
                  <Link href={`/transactions?category=${c.id}`} className="flex-1 truncate text-sm font-medium hover:underline">{c.name}</Link>
                  <span className="text-xs text-faint">{c.txCount}</span>
                  <CategoryDialog init={c} />
                </li>
              ))}
              {g.items.length === 0 && <li className="px-5 py-6 text-center text-sm text-muted">None yet.</li>}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
