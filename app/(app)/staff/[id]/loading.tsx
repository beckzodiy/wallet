// Placeholder shaped like a staff profile, shown the moment a name is tapped.
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading profile" className="fade-in">
      <div className="skeleton mb-4 h-3.5 w-24" />
      <div className="card mb-4 flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-center gap-4">
          <div className="skeleton h-14 w-14 shrink-0 rounded-full" />
          <div className="space-y-2">
            <div className="skeleton h-5 w-40" />
            <div className="skeleton h-3 w-24" />
          </div>
        </div>
        <div className="flex gap-2">
          <div className="skeleton h-10 w-24 rounded-full" />
          <div className="skeleton h-10 w-24 rounded-full" />
        </div>
      </div>
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="card space-y-2 p-4">
            <div className="skeleton h-3 w-1/2" />
            <div className="skeleton h-6 w-2/3" />
          </div>
        ))}
      </div>
      <div className="card overflow-hidden">
        <div className="border-b border-line px-5 py-3.5"><div className="skeleton h-3.5 w-24" /></div>
        <div className="divide-y divide-line">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3">
              <div className="skeleton h-8 w-8 shrink-0 rounded-full" />
              <div className="flex-1 space-y-1.5">
                <div className="skeleton h-3.5 w-2/5" />
                <div className="skeleton h-2.5 w-1/4" />
              </div>
              <div className="space-y-1.5">
                <div className="skeleton ml-auto h-3.5 w-16" />
                <div className="skeleton ml-auto h-2.5 w-12" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
