export function Globe() {
  return (
    <svg className="globe" viewBox="0 0 400 400" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id="g">
          <stop stopColor="#427BFF" stopOpacity=".27" />
          <stop offset="1" stopColor="#427BFF" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="l">
          <stop stopColor="#427BFF" stopOpacity="0" />
          <stop offset=".5" stopColor="#6997FF" stopOpacity=".7" />
          <stop offset="1" stopColor="#427BFF" stopOpacity="0" />
        </linearGradient>
      </defs>
      <circle cx="200" cy="200" r="184" fill="url(#g)" />
      <circle cx="200" cy="200" r="147" stroke="#4E79C9" strokeOpacity=".35" />
      <ellipse
        cx="200"
        cy="200"
        rx="147"
        ry="52"
        stroke="#6B99F2"
        strokeOpacity=".35"
      />
      <ellipse
        cx="200"
        cy="200"
        rx="147"
        ry="104"
        stroke="#6B99F2"
        strokeOpacity=".22"
      />
      <ellipse
        cx="200"
        cy="200"
        rx="57"
        ry="147"
        stroke="#6B99F2"
        strokeOpacity=".35"
      />
      <ellipse
        cx="200"
        cy="200"
        rx="106"
        ry="147"
        stroke="#6B99F2"
        strokeOpacity=".22"
      />
      <path
        d="M53 200h294M75 126h250M75 274h250"
        stroke="#6B99F2"
        strokeOpacity=".2"
      />
      <ellipse
        cx="200"
        cy="200"
        rx="190"
        ry="90"
        transform="rotate(-27 200 200)"
        stroke="url(#l)"
        strokeWidth="2"
      />
      <circle cx="338" cy="100" r="4" fill="#8AB2FF" />
      <circle cx="67" cy="263" r="3" fill="#8AB2FF" />
      <path
        d="m131 97 28 18 20-3 13 16 35-3 18 14-13 20 22 13 18-3 17 17-12 20-28 2-13 25-27 4-13 28-18-5-8-34-22-12-5-36-26-12-6-28Z"
        fill="#427BFF"
        fillOpacity=".12"
        stroke="#6997FF"
        strokeOpacity=".3"
      />
    </svg>
  );
}
