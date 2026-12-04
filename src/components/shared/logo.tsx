export function Logo() {
  return (
    <svg
      className="brand-mark"
      viewBox="0 0 40 44"
      fill="none"
      aria-label="MAS shield"
    >
      <path
        d="M20 2 37 9v12c0 11-6.5 18-17 21C9.5 39 3 32 3 21V9L20 2Z"
        fill="#427BFF"
        fillOpacity=".14"
        stroke="#427BFF"
        strokeWidth="2"
      />
      <path
        d="M11 27V15l9 7 9-7v12M20 22v10"
        stroke="#8B5CF6"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="20" cy="12" r="2" fill="#427BFF" />
      <circle cx="11" cy="30" r="2" fill="#427BFF" />
      <circle cx="29" cy="30" r="2" fill="#427BFF" />
    </svg>
  );
}
