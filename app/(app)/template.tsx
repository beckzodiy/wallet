// Re-mounts on every page change, so each new page fades in softly.
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="fade-in">{children}</div>;
}
