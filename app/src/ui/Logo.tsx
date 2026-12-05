/** Parachute mark: the cords are the trade. A jagged red dump on the left, a green climb on the right, meeting at the coin the canopy catches. */
export function Logo({ size = 28, swing = true }: { size?: number; swing?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden className={swing ? "logo swing" : "logo"}>
      <g className="logo-rig">
        <path d="M5 17.2C5 9.3 11.6 3.8 20 3.8S35 9.3 35 17.2Q31.25 14.3 27.5 17.2 23.75 14.3 20 17.2 16.25 14.3 12.5 17.2 8.75 14.3 5 17.2Z" fill="#ff5b24" />
        <path d="M20 3.8C24.2 7 26.6 11.6 27.5 17.2 23.75 14.3 20 17.2 20 17.2S16.25 14.3 12.5 17.2C13.4 11.6 15.8 7 20 3.8Z" fill="#ffe9cf" />
        <path d="M6.6 18.4 10.4 23.4 12.7 21.5 16.1 27.6 17.6 26.3 19.4 29.6" stroke="#ff5d6c" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M33.4 18.4 20.6 29.6" stroke="#3ed69a" strokeWidth="1.7" strokeLinecap="round" />
        <ellipse cx="20" cy="33.6" rx="4.8" ry="2.4" fill="#9c6a1c" />
        <ellipse cx="20" cy="32.4" rx="4.8" ry="2.4" fill="#f0bd52" />
        <ellipse cx="20" cy="32.4" rx="2.8" ry="1.25" fill="none" stroke="#b9832a" strokeWidth=".8" />
      </g>
    </svg>
  );
}
export function Wordmark() {
  return (
    <span className="wordmark">
      <Logo size={30} />
      <span>Parachute</span>
    </span>
  );
}
