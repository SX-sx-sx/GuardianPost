"use client";

export function WarmPageHeader({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
}) {
  return (
    <header className="warm-page-header card" style={{ padding: "1.5rem 1.65rem", marginBottom: "1.25rem" }}>
      <div className="eyebrow">{eyebrow}</div>
      <h1 className="font-display warm-page-header__title">{title}</h1>
      {subtitle && <p className="warm-page-header__sub">{subtitle}</p>}
    </header>
  );
}
