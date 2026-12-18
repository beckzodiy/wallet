// Placeholder shaped like the usage page, shown while its numbers load.
export function UsageSkeleton({ chips = true }: { chips?: boolean }) {
  return (
    <div aria-busy="true" aria-label="Loading usage">
      {chips && (
        <div className="mb-4 flex gap-2">
          {[24, 28, 28].map((w, i) => <div key={i} className="skeleton h-8 rounded-full" style={{ width: `${w * 4}px` }} />)}
        </div>
      )}
      <div className="skeleton mb-4 h-14 rounded-2xl" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="card space-y-2 p-4 sm:p-5">
            <div className="skeleton h-3 w-2/3" />
            <div className="skeleton h-7 w-1/2" />
            <div className="skeleton h-2.5 w-4/5" />
          </div>
        ))}
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <div className="card p-5">
          <div className="skeleton mb-4 h-4 w-32" />
          <div className="flex h-40 items-end gap-2">
            {[45, 60, 52, 70, 58, 66, 50, 75].map((h, i) => (
              <div key={i} className="skeleton flex-1 rounded-md" style={{ height: `${h}%`, animationDelay: `${i * 60}ms` }} />
            ))}
          </div>
        </div>
        <div className="card space-y-4 p-5">
          <div className="skeleton h-4 w-40" />
          {[80, 60, 45, 30].map((w, i) => (
            <div key={i} className="space-y-1.5">
              <div className="flex justify-between"><div className="skeleton h-3 w-24" /><div className="skeleton h-3 w-10" /></div>
              <div className="skeleton h-1.5 rounded-full" style={{ width: `${w}%` }} />
            </div>
          ))}
        </div>
      </div>
      <div className="card mt-4 divide-y divide-line">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3">
            <div className="flex-1 space-y-1.5">
              <div className="skeleton h-3.5 w-2/5" />
              <div className="skeleton h-2.5 w-1/4" />
            </div>
            <div className="skeleton h-4 w-16" />
            <div className="hidden h-6 items-end gap-0.5 md:flex">
              {[40, 60, 30, 80, 50, 70, 45, 90].map((h, j) => <div key={j} className="skeleton w-2 rounded-sm" style={{ height: `${h}%` }} />)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
