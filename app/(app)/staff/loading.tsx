// Placeholder shaped like the staff ledger, shown at once while it loads.
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading staff" className="fade-in">
      <div className="mb-6 flex items-end justify-between gap-3">
        <div className="space-y-2">
          <div className="skeleton h-8 w-36" />
          <div className="skeleton h-3.5 w-56 max-w-full" />
        </div>
        <div className="skeleton h-10 w-28 rounded-full" />
      </div>
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="card space-y-2 p-4">
            <div className="skeleton h-3 w-1/2" />
            <div className="skeleton h-6 w-2/3" />
          </div>
        ))}
      </div>
      <div className="card divide-y divide-line">
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3.5">
            <div className="skeleton h-10 w-10 shrink-0 rounded-full" />
            <div className="flex-1 space-y-1.5">
              <div className="skeleton h-3.5 w-1/3" />
              <div className="skeleton h-2.5 w-1/5" />
            </div>
            <div className="skeleton h-4 w-20" />
          </div>
        ))}
      </div>
    </div>
  );
}
