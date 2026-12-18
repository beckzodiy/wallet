// Placeholder shaped like the supplies page, shown while it loads.
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading supplies" className="fade-in">
      <div className="mb-6 flex items-end justify-between gap-3">
        <div className="space-y-2">
          <div className="skeleton h-7 w-32" />
          <div className="skeleton h-3.5 w-64 max-w-full" />
        </div>
        <div className="flex gap-2">
          <div className="skeleton h-10 w-24 rounded-xl" />
          <div className="skeleton h-10 w-28 rounded-xl" />
        </div>
      </div>
      <div className="mb-4 flex gap-2">
        {[96, 112, 112].map((w, i) => <div key={i} className="skeleton h-8 rounded-full" style={{ width: w }} />)}
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="card space-y-2 p-4 sm:p-5">
            <div className="skeleton h-3 w-2/3" />
            <div className="skeleton h-7 w-1/2" />
            <div className="skeleton h-2.5 w-4/5" />
          </div>
        ))}
      </div>
      <div className="card mt-4 divide-y divide-line">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3">
            <div className="flex-1 space-y-1.5">
              <div className="skeleton h-3.5 w-2/5" />
              <div className="skeleton h-2.5 w-1/4" />
            </div>
            <div className="skeleton hidden h-4 w-14 md:block" />
            <div className="skeleton h-4 w-16" />
            <div className="skeleton h-8 w-16 rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}
