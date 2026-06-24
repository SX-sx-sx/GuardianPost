"use client";

import { motion, useMotionValue, useTransform, animate } from "framer-motion";
import { useEffect } from "react";
import type { Tier } from "@/lib/api";

const LABELS: Record<Tier, string> = {
  safe: "Looks safe",
  caution: "Be careful",
  scam: "Likely scam",
};

const COLORS: Record<Tier, string> = {
  safe: "var(--safe)",
  caution: "var(--caution)",
  scam: "var(--scam)",
};

export function ScamOMeter({ score, tier, large }: { score: number; tier: Tier; large?: boolean }) {
  const pct = Math.min(100, Math.max(0, score));
  const r = 54;
  const cx = 70;
  const cy = 70;
  const circumference = 2 * Math.PI * r;
  const gaugeLength = Math.PI * r; // 180° semicircle

  const mv = useMotionValue(0);
  const dashOffset = useTransform(mv, (v) => gaugeLength * (1 - v / 100));

  useEffect(() => {
    const ctrl = animate(mv, pct, { duration: 1.1, ease: [0.16, 1, 0.3, 1] });
    return () => ctrl.stop();
  }, [pct, mv]);

  const svgW = large ? 220 : 170;
  const svgH = Math.round(svgW * 0.58);

  return (
    <div style={{ width: svgW, textAlign: "center" }}>
      <svg viewBox="0 0 140 82" width={svgW} height={svgH} aria-hidden>
        {/* Outer glow ring */}
        <g transform={`rotate(-180, ${cx}, ${cy})`}>
          <circle
            r={r + 8} cx={cx} cy={cy}
            fill="none"
            stroke={COLORS[tier]}
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeDasharray={`${gaugeLength + 50} ${circumference + 100}`}
            opacity={0.15}
          />
        </g>
        <g transform={`rotate(-180, ${cx}, ${cy})`}>
          {/* Background track */}
          <circle
            r={r} cx={cx} cy={cy}
            fill="none"
            stroke="rgba(0,0,0,0.08)"
            strokeWidth={13}
            strokeLinecap="round"
            strokeDasharray={`${gaugeLength} ${circumference}`}
          />
          {/* Colored score fill */}
          <motion.circle
            r={r} cx={cx} cy={cy}
            fill="none"
            stroke={COLORS[tier]}
            strokeWidth={13}
            strokeLinecap="round"
            strokeDasharray={`${gaugeLength} ${circumference}`}
            style={{ strokeDashoffset: dashOffset }}
          />
        </g>

        {/* Score number */}
        <text
          x={cx} y={52}
          textAnchor="middle"
          fontSize={large ? 26 : 22}
          fontWeight="800"
          fill={COLORS[tier]}
          fontFamily="inherit"
        >
          {pct}
        </text>

        {/* Tier label */}
        <text
          x={cx} y={66}
          textAnchor="middle"
          fontSize={large ? 10 : 9}
          fontWeight="600"
          fill="var(--text-muted)"
          fontFamily="inherit"
        >
          {LABELS[tier]}
        </text>

        {/* Axis labels */}
        <text x={4}   y={80} fontSize={7.5} fill="var(--text-muted)" fontFamily="inherit" fontWeight="600">Safe</text>
        <text x={70}  y={80} textAnchor="middle" fontSize={7.5} fill="var(--text-muted)" fontFamily="inherit" fontWeight="600">Caution</text>
        <text x={136} y={80} textAnchor="end"    fontSize={7.5} fill="var(--text-muted)" fontFamily="inherit" fontWeight="600">Danger</text>
      </svg>
    </div>
  );
}
