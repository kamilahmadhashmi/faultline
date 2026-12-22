import { memo } from 'react';

export interface FaultlineLogoProps {
  size?: number;
  withWordmark?: boolean;
}

/** Custom FAULTLINE seismic-fracture SVG emblem with animated boot trace. */
export const FaultlineLogo = memo(function FaultlineLogo({
  size = 28,
  withWordmark = true,
}: FaultlineLogoProps) {
  return (
    <span className="fl-logo" aria-label="FAULTLINE">
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        aria-hidden="true"
      >
        <rect
          x="1.5"
          y="1.5"
          width="37"
          height="37"
          rx="8"
          fill="#0c0e12"
          stroke="#323a4b"
          strokeWidth="1.5"
        />
        <path
          d="M6 21H12.5L16.5 10L22.5 31L26.5 17L30 21H34"
          stroke="#ffaa1d"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="120"
          style={{ animation: 'fl-logo-trace 900ms var(--fl-ease-out) both' }}
        />
        <circle cx="22.5" cy="31" r="2.2" fill="#ff415c" />
        <circle cx="16.5" cy="10" r="1.8" fill="#22e3a1" />
      </svg>
      {withWordmark ? <span className="fl-logo-text">FAULTLINE</span> : null}
    </span>
  );
});
