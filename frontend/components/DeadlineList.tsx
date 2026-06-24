"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { calendarFeed, type CalendarFeedItem } from "@/lib/api";
import { formatTime12, parseIsoDate, todayIso } from "@/lib/calendar-utils";
import { RiskBadge } from "./RiskBadge";

const MAX_VISIBLE = 5;

export function DeadlineList() {
  const [events, setEvents] = useState<CalendarFeedItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    calendarFeed()
      .then(setEvents)
      .catch(() => setEvents([]))
      .finally(() => setLoading(false));
  }, []);

  const upcoming = useMemo(() => {
    const today = todayIso();
    return [...events]
      .filter((e) => e.event_date >= today)
      .sort((a, b) => a.event_date.localeCompare(b.event_date) || (a.start_time || "").localeCompare(b.start_time || ""));
  }, [events]);

  const visible = upcoming.slice(0, MAX_VISIBLE);
  const total = upcoming.length;

  if (loading) {
    return <p style={{ color: "var(--muted)", margin: 0, fontSize: "0.88rem" }}>Loading schedule…</p>;
  }

  if (total === 0) {
    return (
      <div className="schedule-widget__empty">
        <p>No upcoming dates. Bill due dates and events appear here.</p>
        <Link href="/calendar" className="schedule-widget__link">Open calendar →</Link>
      </div>
    );
  }

  return (
    <div className="schedule-widget">
      <ul className="schedule-widget__list" aria-label="Upcoming schedule">
        {visible.map((e) => {
          const d = parseIsoDate(e.event_date);
          const day = d?.getDate() ?? "—";
          const mon = d?.toLocaleString(undefined, { month: "short" }) ?? "";
          return (
            <li key={e.id} className="schedule-widget__item">
              <div className="schedule-widget__date" style={{ borderColor: e.color }}>
                <span className="schedule-widget__mon">{mon}</span>
                <span className="schedule-widget__day">{day}</span>
              </div>
              <div className="schedule-widget__body">
                <div className="schedule-widget__title">{e.title}</div>
                <div className="schedule-widget__meta">
                  {e.all_day ? "All day" : formatTime12(e.start_time) || "Timed"}
                  {e.amount ? ` · ${e.amount}` : ""}
                  {e.assignee_name ? ` · ${e.assignee_name}` : ""}
                </div>
              </div>
              {e.tier ? <RiskBadge tier={e.tier} size="sm" /> : (
                <span className="schedule-widget__dot" style={{ background: e.color }} aria-hidden />
              )}
            </li>
          );
        })}
      </ul>
      <Link href="/calendar" className="schedule-widget__footer">
        <CalendarDays size={16} aria-hidden />
        {total > MAX_VISIBLE ? `View all ${total} on calendar` : "Open full calendar"}
        <span aria-hidden> →</span>
      </Link>
    </div>
  );
}
