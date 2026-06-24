"use client";

import { useId } from "react";

/** Custom GuardianPost brand mark — shield + mail + verified check. */
export function GuardianPostMark({
  size = 40,
  className,
  title = "GuardianPost",
  decorative = false,
}: {
  size?: number;
  className?: string;
  title?: string;
  decorative?: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const gradId = `gp-grad-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role={decorative ? "presentation" : "img"}
      aria-label={decorative ? undefined : title}
      aria-hidden={decorative ? true : undefined}
      className={className}
      style={{ display: "block", flex: "none" }}
    >
      {!decorative && <title>{title}</title>}
      <defs>
        <linearGradient id={gradId} x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#9b341f" />
          <stop offset="55%" stopColor="#b96b16" />
          <stop offset="100%" stopColor="#213b72" />
        </linearGradient>
        <filter id={`gp-shadow-${uid}`} x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#15110d" floodOpacity="0.18" />
        </filter>
      </defs>
      <rect
        x="2"
        y="2"
        width="44"
        height="44"
        rx="13"
        fill={`url(#${gradId})`}
        filter={`url(#gp-shadow-${uid})`}
      />
      {/* Shield */}
      <path
        fill="#fffaf1"
        d="M24 9.5 35.5 15v9.2c0 7.2-5.2 12.8-11.5 14.8C17.7 37 12.5 31.4 12.5 24.2V15L24 9.5Z"
      />
      {/* Envelope body */}
      <rect x="17.5" y="21.5" width="13" height="9.5" rx="1.2" fill="none" stroke="#9b341f" strokeWidth="1.6" />
      <path
        fill="none"
        stroke="#9b341f"
        strokeWidth="1.6"
        strokeLinejoin="round"
        d="M17.5 22.2 24 27.2l6.5-5"
      />
      {/* Verified badge */}
      <circle cx="33.5" cy="33.5" r="6.2" fill="#6f8f63" stroke="#fffaf1" strokeWidth="1.4" />
      <path
        fill="none"
        stroke="#fffaf1"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M30.6 33.4l1.7 1.7 3.6-3.8"
      />
    </svg>
  );
}
