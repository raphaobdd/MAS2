export function Globe() {
  return (
    <svg className="globe" viewBox="0 0 440 440" fill="none" aria-hidden="true">
      <defs>
        <radialGradient
          id="mars-surface"
          cx="0"
          cy="0"
          r="1"
          gradientTransform="translate(164 130) rotate(55) scale(300)"
        >
          <stop stopColor="#E78251" />
          <stop offset=".36" stopColor="#B84E30" />
          <stop offset=".76" stopColor="#6E3025" />
          <stop offset="1" stopColor="#2B1714" />
        </radialGradient>
        <linearGradient id="mars-orbit" x1="22" y1="70" x2="420" y2="340">
          <stop stopColor="#F3B08A" stopOpacity="0" />
          <stop offset=".5" stopColor="#F3B08A" stopOpacity=".65" />
          <stop offset="1" stopColor="#F3B08A" stopOpacity="0" />
        </linearGradient>
        <clipPath id="mars-clip">
          <circle cx="220" cy="220" r="156" />
        </clipPath>
      </defs>
      <circle cx="220" cy="220" r="178" stroke="#A65B40" strokeOpacity=".25" />
      <circle cx="220" cy="220" r="156" fill="url(#mars-surface)" />
      <g
        clipPath="url(#mars-clip)"
        opacity=".52"
        stroke="#F3A87D"
        strokeWidth="1.2"
      >
        <path d="M49 155c48-18 95-9 130-22 41-15 75-12 115 2 37 13 75 6 125-10M40 173c54-11 93 8 141-3 46-11 65-21 108-8 44 13 88 11 145-8M45 296c49-21 83-17 130-5 37 9 78 12 118-4 40-16 86-15 140-4M55 317c40-15 80-13 118 1 41 15 78 16 129-3 43-15 87-8 129 2" />
        <path d="M95 226c37-10 61-3 95 6 22 6 44-2 64-10 36-14 74-4 118 6M93 241c38-5 66 7 93 11 33 5 59-11 83-13 38-4 72 7 106 18" />
        <ellipse
          cx="278"
          cy="179"
          rx="39"
          ry="16"
          transform="rotate(-20 278 179)"
        />
        <ellipse
          cx="277"
          cy="179"
          rx="27"
          ry="9"
          transform="rotate(-20 278 179)"
        />
        <ellipse
          cx="161"
          cy="271"
          rx="26"
          ry="11"
          transform="rotate(22 161 271)"
        />
      </g>
      <circle cx="220" cy="220" r="156" stroke="#E09A72" strokeOpacity=".55" />
      <ellipse
        cx="220"
        cy="220"
        rx="208"
        ry="74"
        transform="rotate(-24 220 220)"
        stroke="url(#mars-orbit)"
        strokeWidth="2"
      />
      <circle cx="394" cy="145" r="4" fill="#F4C5A5" />
      <path
        d="M38 76h26m-13-13v26M387 345h20m-10-10v20"
        stroke="#C58A6B"
        strokeOpacity=".55"
      />
    </svg>
  );
}
