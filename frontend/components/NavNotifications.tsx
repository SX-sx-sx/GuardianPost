"use client";

import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  BookOpen,
  CheckCheck,
  FileSearch,
  GraduationCap,
  ShieldAlert,
  Users,
} from "lucide-react";
import { inboxFeed, markInboxSeen, type InboxItem, type Tier } from "@/lib/api";

const KIND_ICON: Record<string, ComponentType<{ size?: number; strokeWidth?: number; "aria-hidden"?: boolean }>> = {
  scan: FileSearch,
  training: GraduationCap,
  drill: ShieldAlert,
  household: Users,
};

const TIER_DOT: Record<Tier, string> = {
  safe: "var(--sage)",
  caution: "var(--amberWarm)",
  scam: "var(--rust)",
};

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function NavNotifications() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<InboxItem[]>([]);
  const [loading, setLoading] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  const unreadCount = items.filter((i) => i.unread).length;

  const load = useCallback(async () => {
    try {
      const rows = await inboxFeed();
      setItems(rows);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    load();
    const timer = window.setInterval(load, 60_000);
    return () => window.clearInterval(timer);
  }, [load]);

  useEffect(() => {
    if (!open) return;
    load();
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
  }, [open, load]);

  async function onOpen() {
    const next = !open;
    setOpen(next);
    if (!next) return;
    try {
      const rows = await inboxFeed();
      setItems(rows);
      if (rows.some((i) => i.unread)) {
        await markInboxSeen().catch(() => {});
        setItems(rows.map((i) => ({ ...i, unread: false })));
      }
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }

  async function markAllRead() {
    await markInboxSeen().catch(() => {});
    setItems((prev) => prev.map((i) => ({ ...i, unread: false })));
  }

  function go(href: string) {
    setOpen(false);
    router.push(href);
  }

  return (
    <div className="warm-nav__menu-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`warm-nav__icon-btn${open ? " is-open" : ""}`}
        aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={onOpen}
      >
        <Bell size={22} strokeWidth={2} />
        {unreadCount > 0 && (
          <span className="warm-nav__badge" aria-hidden>
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="warm-nav__notif-panel" role="dialog" aria-label="Notifications">
          <div className="warm-nav__notif-head">
            <div>
              <span className="warm-nav__notif-title">Notifications</span>
              <span className="warm-nav__notif-sub">Family scans, training &amp; drills</span>
            </div>
            {unreadCount > 0 && (
              <button type="button" className="warm-nav__notif-mark" onClick={markAllRead}>
                <CheckCheck size={15} aria-hidden />
                Mark all read
              </button>
            )}
          </div>

          <ul className="warm-nav__notif-list">
            {loading && items.length === 0 ? (
              <li className="warm-nav__notif-empty">Loading…</li>
            ) : items.length === 0 ? (
              <li className="warm-nav__notif-empty">
                <Bell size={28} strokeWidth={1.5} aria-hidden />
                <span>Nothing new</span>
                <span className="warm-nav__notif-empty-hint">
                  Scans, Academy progress and drills will show up here.
                </span>
              </li>
            ) : (
              items.map((item) => {
                const Icon = KIND_ICON[item.kind] ?? BookOpen;
                const dot =
                  item.tier && item.tier in TIER_DOT
                    ? TIER_DOT[item.tier as Tier]
                    : "var(--borderWarm)";
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={`warm-nav__notif-item${item.unread ? " is-unread" : ""}`}
                      onClick={() => go(item.href)}
                    >
                      <span
                        className="warm-nav__notif-icon"
                        style={{ "--notif-accent": dot } as React.CSSProperties}
                        aria-hidden
                      >
                        <Icon size={18} strokeWidth={2} />
                      </span>
                      <span className="warm-nav__notif-copy">
                        <span className="warm-nav__notif-item-title">{item.title}</span>
                        <span className="warm-nav__notif-item-body">{item.body}</span>
                        <span className="warm-nav__notif-time">{relativeTime(item.created_at)}</span>
                      </span>
                      {item.unread && <span className="warm-nav__notif-dot" aria-hidden />}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
