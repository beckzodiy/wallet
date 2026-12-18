// Odometer-style number: each digit rolls up into place when the page opens.
// Pure CSS, so it works before the page's scripts load; screen readers get the plain value.
const STRIP = "01234567890123456789".split("");

export function Odometer({ value, delay = 0 }: { value: string; delay?: number }) {
  const chars = [...value];
  const digitsAfter = (i: number) => chars.slice(i + 1).filter((c) => /\d/.test(c)).length;
  return (
    <span className="odo" aria-label={value} role="img">
      {chars.map((c, i) =>
        /\d/.test(c) ? (
          <span key={i} className="odo-digit" aria-hidden>
            <span className="odo-strip" style={{ ["--d" as string]: 10 + Number(c), animationDelay: `${delay + digitsAfter(i) * 70}ms` }}>
              {STRIP.map((d, j) => <span key={j}>{d}</span>)}
            </span>
          </span>
        ) : (
          <span key={i} aria-hidden>{c}</span>
        ),
      )}
    </span>
  );
}
