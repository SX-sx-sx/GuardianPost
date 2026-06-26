"use client";

import { useEffect, useRef, useState, type ComponentType } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import {
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  ChevronDown,
  History,
  LogOut,
  Menu,
  ShieldAlert,
  TrendingUp,
  UserCircle,
  Users,
  X,
} from "lucide-react";
import { Brand } from "./Brand";
import { NavNotifications } from "./NavNotifications";
import { logout } from "@/lib/api";

export type NavVariant = "public" | "owner" | "member";

type NavLink = { href: string; label: string; paths?: string[] };

const PUBLIC_LINKS: NavLink[] = [
  { href: "/", label: "Home", paths: ["/"] },
  { href: "/learn", label: "Academy", paths: ["/learn"] },
  { href: "/#moments", label: "Why it helps", paths: [] },
  { href: "/#faq", label: "FAQs", paths: [] },
];

const OWNER_LINKS: NavLink[] = [
  { href: "/dashboard", label: "Household", paths: ["/dashboard", "/account", "/trends", "/simulate"] },
  { href: "/check", label: "Scan", paths: ["/check"] },
  { href: "/history", label: "Scan history", paths: ["/history"] },
  { href: "/calendar", label: "Calendar", paths: ["/calendar"] },
  { href: "/learn", label: "Academy", paths: ["/learn"] },
];

const MEMBER_LINKS: NavLink[] = [
  { href: "/check", label: "Home", paths: ["/check"] },
  { href: "/alerts", label: "Inbox", paths: ["/alerts"] },
  { href: "/history", label: "Scan history", paths: ["/history"] },
  { href: "/calendar", label: "Calendar", paths: ["/calendar"] },
  { href: "/learn", label: "Academy", paths: ["/learn"] },
];

function linkActive(current: string, l: NavLink) {
  const paths = l.paths ?? [l.href];
  if (l.href.startsWith("/#")) return false;
  return paths.includes(current);
}

type MenuItem = {
  href?: string;
  label: string;
  icon: ComponentType<{ size?: number; strokeWidth?: number; "aria-hidden"?: boolean }>;
  onClick?: () => void;
  danger?: boolean;
};

function NavUserMenu({ variant, userName }: { variant: NavVariant; userName?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function signOut() {
    setOpen(false);
    await logout();
    router.replace("/");
  }

  const items: MenuItem[] =
    variant === "owner"
      ? [
          { href: "/analysis", label: "My safety profile", icon: BarChart3 },
          { href: "/account", label: "Manage household", icon: Users },
          { href: "/trends", label: "Household trends", icon: TrendingUp },
          { href: "/simulate", label: "Phishing drills", icon: ShieldAlert },
          { href: "/learn", label: "Academy", icon: BookOpen },
          { onClick: signOut, label: "Sign out", icon: LogOut, danger: true },
        ]
      : [
          { href: "/analysis", label: "My safety profile", icon: BarChart3 },
          { href: "/alerts", label: "Inbox", icon: Bell },
          { href: "/check", label: "Security lab", icon: ShieldAlert },
          { href: "/history", label: "Scan history", icon: History },
          { href: "/calendar", label: "Calendar", icon: Calendar },
          { href: "/learn", label: "Academy", icon: BookOpen },
          { onClick: signOut, label: "Sign out", icon: LogOut, danger: true },
        ];

  return (
    <div className="warm-nav__menu-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`warm-nav__avatar${open ? " is-open" : ""}`}
        aria-label={userName ? `Account menu: ${userName}` : "Account menu"}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
      >
        {userName ? userName.charAt(0).toUpperCase() : <UserCircle size={22} />}
        <ChevronDown size={14} className="warm-nav__avatar-chevron" aria-hidden />
      </button>

      {open && (
        <div className="warm-nav__dropdown" role="menu">
          {userName && (
            <div className="warm-nav__dropdown-header">
              <span className="warm-nav__dropdown-name">{userName}</span>
              <span className="warm-nav__dropdown-role">
                {variant === "owner" ? "Household owner" : "Family member"}
              </span>
            </div>
          )}
          <ul className="warm-nav__dropdown-list">
            {items.map((item) => (
              <li key={item.label} role="none">
                {item.href ? (
                  <Link
                    href={item.href}
                    role="menuitem"
                    className="warm-nav__dropdown-item"
                    onClick={() => setOpen(false)}
                  >
                    <item.icon size={18} strokeWidth={2} aria-hidden />
                    {item.label}
                  </Link>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    className={`warm-nav__dropdown-item${item.danger ? " is-danger" : ""}`}
                    onClick={item.onClick}
                  >
                    <item.icon size={18} strokeWidth={2} aria-hidden />
                    {item.label}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function MobileOffcanvas({
  open,
  onClose,
  links,
  variant,
  onSignOut,
}: {
  open: boolean;
  onClose: () => void;
  links: NavLink[];
  variant: NavVariant;
  onSignOut?: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="warm-nav__offcanvas" role="dialog" aria-modal="true" aria-label="Menu">
      <button type="button" className="warm-nav__offcanvas-backdrop" aria-label="Close menu" onClick={onClose} />
      <div className="warm-nav__offcanvas-panel">
        <div className="warm-nav__offcanvas-head">
          <span className="eyebrow">Menu</span>
          <button type="button" className="warm-nav__offcanvas-close" aria-label="Close menu" onClick={onClose}>
            <X size={22} aria-hidden />
          </button>
        </div>
        <nav className="warm-nav__offcanvas-nav" aria-label="Mobile">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="warm-nav__offcanvas-link" onClick={onClose}>
              {l.label}
            </Link>
          ))}
        </nav>
        {variant === "public" && (
          <div className="warm-nav__offcanvas-cta">
            <Link href="/#quick-scan" className="btn btn-secondary btn-block" onClick={onClose}>
              Try a free scan
            </Link>
            <Link href="/signup" className="btn btn-primary btn-block" onClick={onClose}>
              Get started
            </Link>
          </div>
        )}
        {variant !== "public" && onSignOut && (
          <div className="warm-nav__offcanvas-cta">
            <button
              type="button"
              className="btn btn-secondary btn-block"
              style={{ color: "var(--scam)" }}
              onClick={() => { onClose(); onSignOut(); }}
            >
              Sign out
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

export function WarmTopNav({
  variant = "public",
  userName,
  activePath,
}: {
  variant?: NavVariant;
  userName?: string;
  activePath?: string;
}) {
  const router = useRouter();
  const path = usePathname();
  const current = activePath ?? path;
  const [menuOpen, setMenuOpen] = useState(false);

  const links = variant === "owner" ? OWNER_LINKS : variant === "member" ? MEMBER_LINKS : PUBLIC_LINKS;
  const homeHref = variant === "owner" ? "/dashboard" : variant === "member" ? "/check" : "/";

  async function handleSignOut() {
    await logout();
    router.replace("/");
  }

  return (
    <header className="warm-nav">
      <button type="button" className="warm-nav__brand" onClick={() => router.push(homeHref)}>
        <Brand size={44} />
      </button>

      <nav className="warm-nav__links warm-nav__links--desktop" aria-label="Main">
        {links.map((l) => (
          <Link
            key={`${l.href}-${l.label}`}
            href={l.href}
            className={`warm-nav__link${linkActive(current, l) ? " is-active" : ""}`}
          >
            {l.label}
          </Link>
        ))}
      </nav>

      <div className="warm-nav__actions">
        {variant === "public" && (
          <Link href="/signup" className="warm-nav__cta warm-nav__cta--desktop btn btn-primary">
            Get started
          </Link>
        )}
        {variant !== "public" && <NavNotifications />}
        {variant !== "public" && <NavUserMenu variant={variant} userName={userName} />}
        <button
          type="button"
          className={`warm-nav__menu-toggle${menuOpen ? " is-open" : ""}`}
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((v) => !v)}
        >
          {menuOpen ? <X size={22} aria-hidden /> : <Menu size={22} aria-hidden />}
        </button>
      </div>

      <MobileOffcanvas
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        links={links}
        variant={variant}
        onSignOut={variant !== "public" ? handleSignOut : undefined}
      />
    </header>
  );
}

export function navVariantForUser(user: { role?: string } | null): NavVariant {
  if (!user) return "public";
  return user.role === "owner" ? "owner" : "member";
}
