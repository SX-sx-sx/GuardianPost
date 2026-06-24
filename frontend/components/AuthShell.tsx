"use client";

import Link from "next/link";
import { WarmTopNav } from "./WarmTopNav";
import { Brand } from "./Brand";
import { WarmFooter } from "./WarmFooter";

export function AuthShell({
  title,
  subtitle,
  children,
  lead,
  backHref = "/",
  backLabel = "← Back to home",
  maxWidth = 960,
}: {
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  lead?: React.ReactNode;
  backHref?: string;
  backLabel?: string;
  maxWidth?: number;
}) {
  return (
    <main className="warm-shell" style={{ maxWidth }}>
      <WarmTopNav variant="public" />
      <Link href={backHref} className="warm-auth-back">
        {backLabel}
      </Link>
      {lead ? (
        <div className="home-warm-grid auth-shell-grid">
          <section>{lead}</section>
          <section>
            {title && (
              <>
                <h1 className="font-display auth-shell-title">{title}</h1>
                {subtitle && <p className="auth-shell-sub">{subtitle}</p>}
              </>
            )}
            {children}
          </section>
        </div>
      ) : (
        <>
          <div style={{ marginTop: "1rem" }}>
            <Brand size={48} />
          </div>
          {title && (
            <h1 className="font-display" style={{ fontSize: "clamp(1.75rem, 3vw, 2.25rem)", margin: "1rem 0 0.4rem", lineHeight: 1.15 }}>
              {title}
            </h1>
          )}
          {subtitle && <p style={{ color: "var(--muted)", margin: "0 0 1.25rem", lineHeight: 1.55 }}>{subtitle}</p>}
          {children}
        </>
      )}
      <WarmFooter />
    </main>
  );
}

export function AuthCard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`card warm-auth-card ${className}`.trim()} style={{ padding: "1.5rem" }}>
      {children}
    </div>
  );
}
