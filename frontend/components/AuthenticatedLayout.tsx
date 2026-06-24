"use client";

import { WarmTopNav, navVariantForUser, type NavVariant } from "./WarmTopNav";
import { WarmFooter } from "./WarmFooter";

export function AuthenticatedLayout({
  user,
  userName,
  navVariant,
  activePath,
  header,
  shellClass = "",
  maxWidth,
  showFooter = true,
  children,
}: {
  user?: { role?: string } | null;
  userName?: string;
  navVariant?: NavVariant;
  activePath?: string;
  header?: React.ReactNode;
  shellClass?: string;
  maxWidth?: number;
  showFooter?: boolean;
  children: React.ReactNode;
}) {
  const variant = navVariant ?? (user ? navVariantForUser(user) : "public");

  return (
    <main
      className={`warm-shell${shellClass ? ` ${shellClass}` : ""}`}
      style={maxWidth ? { maxWidth } : undefined}
    >
      <WarmTopNav variant={variant} userName={userName} activePath={activePath} />
      {header}
      {children}
      {showFooter && <WarmFooter />}
    </main>
  );
}
