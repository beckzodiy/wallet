// Placeholder shaped like a supply item page, shown while it loads.
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading item" className="fade-in">
      <div className="skeleton mb-4 h-4 w-20" />
      <div className="mb-6 flex items-end justify-between gap-3">
        <div className="space-y-2">
          <div className="skeleton h-7 w-48" />
          <div className="skeleton h-3.5 w-40" />
        </div>
        <div className="skeleton h-10 w-24 rounded-xl" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="card space-y-2 p-4 sm:p-5">
            <div className="skeleton h-3 w-2/3" />
            <div className="skeleton h-7 w-1/2" />
          </div>
        ))}
      </div>
      <div className="card mt-4 p-5">
        <div className="skeleton mb-4 h-4 w-32" />
        <div className="flex h-32 items-end gap-2">
          {[40, 55, 48, 65, 52, 60, 45, 70].map((h, i) => <div key={i} className="skeleton flex-1 rounded-md" style={{ height: `${h}%` }} />)}
        </div>
      </div>
      <div className="card mt-4 divide-y divide-line">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3">
            <div className="flex-1 space-y-1.5"><div className="skeleton h-3.5 w-1/3" /><div className="skeleton h-2.5 w-1/5" /></div>
            <div className="skeleton h-4 w-16" />
          </div>
        ))}
      </div>
    </div>
  );
}
