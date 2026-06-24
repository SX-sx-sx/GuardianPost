import type { Tier } from "@/lib/api";
import { AlertCircle, AlertTriangle, CheckCircle2 } from "lucide-react";

const STYLES: Record<
  Tier,
  { bg: string; fg: string; label: string; Icon: typeof CheckCircle2 }
> = {
  safe: { bg: "var(--sageSoft)", fg: "var(--sage)", label: "Looks safe", Icon: CheckCircle2 },
  caution: { bg: "var(--amberSoft)", fg: "var(--amberWarm)", label: "Be careful", Icon: AlertCircle },
  scam: { bg: "var(--rustSoft)", fg: "var(--rust)", label: "Likely scam", Icon: AlertTriangle },
};

export function RiskBadge({ tier, size = "md" }: { tier: Tier; size?: "sm" | "md" | "lg" }) {
  const s = STYLES[tier];
  const pad = size === "lg" ? "0.55rem 1.1rem" : size === "sm" ? "0.25rem 0.7rem" : "0.45rem 0.95rem";
  const font = size === "lg" ? "1.15rem" : size === "sm" ? "0.875rem" : "1rem";
  const icon = size === "lg" ? 22 : size === "sm" ? 16 : 18;
  const minH = size === "sm" ? 36 : 44;

  return (
    <span
      className="risk-badge"
      style={{
        background: s.bg,
        color: s.fg,
        padding: pad,
        fontSize: font,
        borderRadius: 999,
        fontWeight: 700,
        display: "inline-flex",
        alignItems: "center",
        gap: "0.45rem",
        whiteSpace: "nowrap",
        minHeight: minH,
      }}
    >
      <s.Icon size={icon} strokeWidth={2.25} aria-hidden />
      {s.label}
    </span>
  );
}
