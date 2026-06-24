// GuardianPost wordmark — warm family protection hub.
import { GuardianPostMark } from "./GuardianPostMark";

/** Shared nav/auth tagline — keep ≤28 chars; renders uppercase with wide letter-spacing. */
export const BRAND_TAGLINE = "Doubts checked together";

export function LogoMark({ size = 40 }: { size?: number }) {
  return <GuardianPostMark size={size} className="brand-mark" decorative />;
}

export function Brand({ size = 40, tagline = BRAND_TAGLINE }: { size?: number; tagline?: string }) {
  return (
    <div className="brand" style={{ display: "flex", alignItems: "center", gap: "0.7rem" }}>
      <LogoMark size={size} />
      <div style={{ lineHeight: 1.1 }}>
        <div style={{ fontWeight: 800, fontSize: size * 0.48, letterSpacing: "-0.01em", color: "var(--ink)" }}>
          Guardian<span className="gradient-text">Post</span>
        </div>
        {tagline && (
          <div
            style={{
              color: "var(--rust)",
              fontSize: size * 0.26,
              fontWeight: 600,
              textTransform: "uppercase",
              letterSpacing: "0.18em",
            }}
          >
            {tagline}
          </div>
        )}
      </div>
    </div>
  );
}
