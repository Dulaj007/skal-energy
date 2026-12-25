/** The word mark. The ring over the A is drawn by the page: full at the end, when SKAL becomes SKÅL. */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`logo ${className}`}>
      <span aria-hidden="true">
        SK
        <span className="logo-a">
          <svg viewBox="0 0 20 20" className="logo-ring">
            <circle cx="10" cy="10" r="7" />
            <circle cx="10" cy="10" r="7" pathLength="1" className="logo-ring-done" />
          </svg>
          A
        </span>
        L
      </span>
      <span className="sr-only">Skal</span>
    </span>
  );
}
