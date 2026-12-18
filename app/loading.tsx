// First open of the site: a calm splash shows at once while the workspace loads.
import { Logo } from "@/components/auth-form";

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Opening Wallet" className="fixed inset-0 grid place-items-center bg-bg">
      <div className="flex flex-col items-center gap-5">
        <div className="splash-logo"><Logo size={64} /></div>
        <div className="h-1 w-28 overflow-hidden rounded-full bg-surface-2">
          <div className="splash-bar h-full rounded-full bg-brand" />
        </div>
      </div>
    </div>
  );
}
