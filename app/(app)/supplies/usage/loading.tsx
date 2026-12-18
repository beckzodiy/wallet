import { UsageSkeleton } from "./skeleton";

export default function Loading() {
  return (
    <div className="fade-in">
      <div className="skeleton mb-4 h-4 w-20" />
      <div className="mb-6 space-y-2">
        <div className="skeleton h-7 w-28" />
        <div className="skeleton h-3.5 w-72 max-w-full" />
      </div>
      <UsageSkeleton />
    </div>
  );
}
