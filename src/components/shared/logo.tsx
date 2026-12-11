export function Logo() {
  return (
    <svg
      className="brand-mark"
      viewBox="0 0 48 48"
      fill="none"
      role="img"
      aria-label="MARS"
    >
      <circle
        cx="24"
        cy="24"
        r="20"
        stroke="currentColor"
        strokeWidth="1.5"
        opacity=".55"
      />
      <path
        d="M6 34c12 5 28 2 36-10"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity=".6"
      />
      <path
        d="m13 31 5-16 6 9 6-9 5 16"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="36" cy="11" r="2" fill="currentColor" />
    </svg>
  );
}
