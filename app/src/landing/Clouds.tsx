import { Logo } from "../ui/Logo";

/**
 * A dusk sky with drifting clouds, made from SVG fractal noise: one layer for the
 * shadowed undersides, one for the lit tops, each masked to the lower part of the sky.
 */
export function Clouds() {
  return (
    <div className="clouds" aria-hidden>
      <svg className="cloud-layer far" preserveAspectRatio="none" viewBox="0 0 2400 900">
        <defs>
          <filter id="cl-far" x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.0018 0.0048" numOctaves="5" seed="8" />
            <feColorMatrix values="0 0 0 0 0.62  0 0 0 0 0.62  0 0 0 0 0.78  0 0 0 2.4 -1.15" />
          </filter>
          <linearGradient id="cl-mask-g" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#000" />
            <stop offset="0.35" stopColor="#555" />
            <stop offset="1" stopColor="#fff" />
          </linearGradient>
          <mask id="cl-mask">
            <rect width="2400" height="900" fill="url(#cl-mask-g)" />
          </mask>
        </defs>
        <rect width="2400" height="900" filter="url(#cl-far)" mask="url(#cl-mask)" />
      </svg>
      <svg className="cloud-layer near" preserveAspectRatio="none" viewBox="0 0 2400 900">
        <defs>
          <filter id="cl-near" x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.0024 0.0075" numOctaves="6" seed="21" />
            <feColorMatrix values="0 0 0 0 1  0 0 0 0 0.94  0 0 0 0 0.88  0 0 0 2.8 -1.45" />
          </filter>
          <linearGradient id="cl-mask2-g" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0.25" stopColor="#000" />
            <stop offset="0.7" stopColor="#aaa" />
            <stop offset="1" stopColor="#fff" />
          </linearGradient>
          <mask id="cl-mask2">
            <rect width="2400" height="900" fill="url(#cl-mask2-g)" />
          </mask>
        </defs>
        <rect width="2400" height="900" filter="url(#cl-near)" mask="url(#cl-mask2)" />
      </svg>
      <div className="drifter">
        <Logo size={46} />
      </div>
    </div>
  );
}
