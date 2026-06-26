"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  List,
  Plus,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  CalendarFeedItem,
  CalendarPerson,
  calendarFeed,
  calendarPeople,
  createCalendarEntry,
  deleteCalendarEntry,
  updateCalendarEntry,
} from "@/lib/api";
import {
  addDays,
  addMonths,
  formatTime12,
  monthGrid,
  monthLabel,
  parseIsoDate,
  sameDay,
  toIsoDate,
  todayIso,
  weekDays,
  weekdayHeaders,
} from "@/lib/calendar-utils";
import { RiskBadge } from "./RiskBadge";

type ViewMode = "month" | "week" | "agenda";

type FormState = {
  title: string;
  event_date: string;
  description: string;
  all_day: boolean;
  start_time: string;
  end_time: string;
  visibility: "private" | "household";
};

const EMPTY_FORM: FormState = {
  title: "",
  event_date: todayIso(),
  description: "",
  all_day: true,
  start_time: "09:00",
  end_time: "10:00",
  visibility: "household",
};

export function FamilyCalendar({ isOwner }: { isOwner: boolean }) {
  const router = useRouter();
  const [feed, setFeed] = useState<CalendarFeedItem[]>([]);
  const [people, setPeople] = useState<CalendarPerson[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<ViewMode>("month");
  const [cursor, setCursor] = useState(() => new Date());
  const [personFilter, setPersonFilter] = useState<Set<number>>(new Set());
  const [showBills, setShowBills] = useState(true);
  const [modal, setModal] = useState<"create" | "edit" | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [editing, setEditing] = useState<CalendarFeedItem | null>(null);
  const [detail, setDetail] = useState<CalendarFeedItem | null>(null);
  const [showMsg, setShowMsg] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [f, p] = await Promise.all([calendarFeed(), calendarPeople()]);
      setFeed(f);
      setPeople(p);
      setPersonFilter(new Set(p.map((x) => x.id)));
    } catch {
      setFeed([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Collapse the original-message panel whenever a different event is opened.
  useEffect(() => {
    setShowMsg(false);
  }, [detail?.id]);

  const filtered = useMemo(() => {
    return feed.filter((e) => {
      if (e.source === "document" && !showBills) return false;
      if (!personFilter.has(e.assignee_id)) return false;
      return true;
    });
  }, [feed, personFilter, showBills]);

  const eventsByDate = useMemo(() => {
    const map: Record<string, CalendarFeedItem[]> = {};
    for (const e of filtered) {
      if (!map[e.event_date]) map[e.event_date] = [];
      map[e.event_date].push(e);
    }
    return map;
  }, [filtered]);

  function togglePerson(id: number) {
    setPersonFilter((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function openCreate(date?: Date) {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      event_date: date ? toIsoDate(date) : todayIso(),
      visibility: "household",
    });
    setModal("create");
    setError("");
  }

  function openEdit(ev: CalendarFeedItem) {
    if (ev.source !== "custom" || !ev.entry_id) return;
    setEditing(ev);
    setForm({
      title: ev.title,
      event_date: ev.event_date,
      description: ev.description,
      all_day: ev.all_day,
      start_time: ev.start_time || "09:00",
      end_time: ev.end_time || "10:00",
      visibility: ev.visibility as "private" | "household",
    });
    setModal("edit");
    setDetail(null);
    setError("");
  }

  async function saveEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim()) {
      setError("Title is required");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const body = {
        title: form.title.trim(),
        event_date: form.event_date,
        description: form.description,
        all_day: form.all_day,
        start_time: form.all_day ? null : form.start_time,
        end_time: form.all_day ? null : form.end_time,
        visibility: form.visibility,
      };
      if (modal === "edit" && editing?.entry_id) {
        await updateCalendarEntry(editing.entry_id, body);
      } else {
        await createCalendarEntry(body);
      }
      setModal(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save event");
    } finally {
      setBusy(false);
    }
  }

  async function removeEvent() {
    if (!editing?.entry_id) return;
    if (!window.confirm("Delete this event? This cannot be undone.")) return;
    setBusy(true);
    try {
      await deleteCalendarEntry(editing.entry_id);
      setModal(null);
      setDetail(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete");
    } finally {
      setBusy(false);
    }
  }

  const today = new Date();
  const grid = monthGrid(cursor);
  const week = weekDays(cursor);

  const agendaItems = useMemo(() => {
    const start = toIsoDate(cursor);
    return filtered.filter((e) => e.event_date >= start).slice(0, 40);
  }, [filtered, cursor]);

  if (loading) {
    return (
      <div className="loading-state card" style={{ minHeight: 320 }}>
        <div className="loading-state__spinner" aria-hidden />
        <p style={{ color: "var(--muted)", margin: 0 }}>Loading calendar…</p>
      </div>
    );
  }

  return (
    <div className="fcal">
      <div className="fcal__layout">
        <aside className="fcal__sidebar card">
          <button type="button" className="btn btn-primary fcal__create" onClick={() => openCreate()}>
            <Plus size={18} aria-hidden />
            New event
          </button>

          <div className="fcal__mini">
            <div className="fcal__mini-head">
              <button type="button" className="fcal__nav-btn" aria-label="Previous month" onClick={() => setCursor(addMonths(cursor, -1))}>
                <ChevronLeft size={16} />
              </button>
              <span>{monthLabel(cursor)}</span>
              <button type="button" className="fcal__nav-btn" aria-label="Next month" onClick={() => setCursor(addMonths(cursor, 1))}>
                <ChevronRight size={16} />
              </button>
            </div>
            <div className="fcal__mini-grid">
              {weekdayHeaders().map((d) => (
                <span key={d} className="fcal__mini-dow">{d.charAt(0)}</span>
              ))}
              {monthGrid(cursor).map(({ date, inMonth }, i) => {
                const iso = toIsoDate(date);
                const has = (eventsByDate[iso]?.length ?? 0) > 0;
                const isToday = sameDay(date, today);
                return (
                  <button
                    key={i}
                    type="button"
                    className={`fcal__mini-day${!inMonth ? " is-muted" : ""}${isToday ? " is-today" : ""}${has ? " has-events" : ""}`}
                    onClick={() => setCursor(date)}
                  >
                    {date.getDate()}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="fcal__filters">
            <div className="fcal__filters-title">
              <Users size={16} aria-hidden />
              Household calendar
            </div>
            <label className="fcal__filter">
              <input type="checkbox" checked={showBills} onChange={(e) => setShowBills(e.target.checked)} />
              <span className="fcal__filter-swatch" style={{ background: "#4a6fa5" }} />
              Bill due dates (from scans)
            </label>
            {people.map((p) => (
              <label key={p.id} className="fcal__filter">
                <input type="checkbox" checked={personFilter.has(p.id)} onChange={() => togglePerson(p.id)} />
                <span className="fcal__filter-swatch" style={{ background: p.color }} />
                {p.name}
                {p.role === "owner" && <span className="fcal__filter-tag">Owner</span>}
              </label>
            ))}
          </div>
        </aside>

        <div className="fcal__main card">
          <div className="fcal__toolbar">
            <div className="fcal__toolbar-left">
              <button type="button" className="btn btn-secondary fcal__today" onClick={() => setCursor(new Date())}>Today</button>
              <button type="button" className="fcal__nav-btn" aria-label="Previous" onClick={() => setCursor(view === "month" ? addMonths(cursor, -1) : addDays(cursor, -7))}>
                <ChevronLeft size={20} />
              </button>
              <button type="button" className="fcal__nav-btn" aria-label="Next" onClick={() => setCursor(view === "month" ? addMonths(cursor, 1) : addDays(cursor, 7))}>
                <ChevronRight size={20} />
              </button>
              <h2 className="fcal__period">
                {view === "week"
                  ? `Week of ${week[0].toLocaleDateString(undefined, { month: "short", day: "numeric" })}`
                  : monthLabel(cursor)}
              </h2>
            </div>
            <div className="fcal__view-tabs" role="tablist">
              {(["month", "week", "agenda"] as ViewMode[]).map((v) => (
                <button
                  key={v}
                  type="button"
                  role="tab"
                  aria-selected={view === v}
                  className={`fcal__view-tab${view === v ? " is-active" : ""}`}
                  onClick={() => setView(v)}
                >
                  {v === "month" && <CalendarDays size={15} aria-hidden />}
                  {v === "week" && "Week"}
                  {v === "agenda" && <><List size={15} aria-hidden /> Agenda</>}
                </button>
              ))}
            </div>
          </div>

          {view === "month" && (
            <div className="fcal__month">
              <div className="fcal__month-head">
                {weekdayHeaders().map((d) => (
                  <div key={d} className="fcal__month-dow">{d}</div>
                ))}
              </div>
              <div className="fcal__month-grid">
                {grid.map(({ date, inMonth }, i) => {
                  const iso = toIsoDate(date);
                  const dayEvents = eventsByDate[iso] ?? [];
                  const isToday = sameDay(date, today);
                  return (
                    <div key={i} className={`fcal__day${!inMonth ? " is-other" : ""}${isToday ? " is-today" : ""}`} onDoubleClick={() => openCreate(date)}>
                      <div className="fcal__day-num">{date.getDate()}</div>
                      <div className="fcal__day-events">
                        {dayEvents.slice(0, 3).map((ev) => (
                          <button key={ev.id} type="button" className="fcal__event-chip" style={{ background: ev.color }} onClick={() => setDetail(ev)}>
                            {!ev.all_day && ev.start_time && <span className="fcal__event-time">{formatTime12(ev.start_time)} </span>}
                            {ev.title}
                          </button>
                        ))}
                        {dayEvents.length > 3 && (
                          <button type="button" className="fcal__more" onClick={() => { setCursor(date); setView("agenda"); }}>
                            +{dayEvents.length - 3} more
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {view === "week" && (
            <div className="fcal__week">
              {week.map((date) => {
                const iso = toIsoDate(date);
                const dayEvents = eventsByDate[iso] ?? [];
                const isToday = sameDay(date, today);
                return (
                  <div key={iso} className={`fcal__week-col${isToday ? " is-today" : ""}`}>
                    <div className="fcal__week-col-head">
                      <span className="fcal__week-dow">{date.toLocaleString(undefined, { weekday: "short" })}</span>
                      <span className="fcal__week-day">{date.getDate()}</span>
                    </div>
                    <div className="fcal__week-body">
                      {dayEvents.length === 0 ? (
                        <button type="button" className="fcal__week-empty" onClick={() => openCreate(date)}>+ Add</button>
                      ) : (
                        dayEvents.map((ev) => (
                          <button key={ev.id} type="button" className="fcal__week-event" style={{ borderLeftColor: ev.color }} onClick={() => setDetail(ev)}>
                            <div className="fcal__week-event-title">{ev.title}</div>
                            <div className="fcal__week-event-meta">
                              {ev.all_day ? "All day" : formatTime12(ev.start_time)}
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {view === "agenda" && (
            <div className="fcal__agenda">
              {agendaItems.length === 0 ? (
                <div className="fcal__agenda-empty">
                  <p>No upcoming events.</p>
                  <button type="button" className="btn btn-primary" onClick={() => openCreate()}>Create event</button>
                </div>
              ) : (
                agendaItems.map((ev) => {
                  const d = parseIsoDate(ev.event_date);
                  return (
                    <button key={ev.id} type="button" className="fcal__agenda-row" onClick={() => setDetail(ev)}>
                      <div className="fcal__agenda-date">
                        <span className="fcal__agenda-month">{d?.toLocaleString(undefined, { month: "short" })}</span>
                        <span className="fcal__agenda-day">{d?.getDate()}</span>
                      </div>
                      <div className="fcal__agenda-body">
                        <div className="fcal__agenda-title">{ev.title}</div>
                        <div className="fcal__agenda-meta">
                          {ev.all_day ? "All day" : formatTime12(ev.start_time)} · {ev.assignee_name}
                        </div>
                      </div>
                      {ev.tier && <RiskBadge tier={ev.tier} size="sm" />}
                      <span className="fcal__agenda-bar" style={{ background: ev.color }} aria-hidden />
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      {detail && (
        <>
          <div className="fcal__backdrop" onClick={() => setDetail(null)} aria-hidden />
          <div className="fcal__detail card" role="dialog" aria-label="Event details">
            <button type="button" className="fcal__detail-close" aria-label="Close" onClick={() => setDetail(null)}><X size={18} /></button>
            <div className="fcal__detail-bar" style={{ background: detail.color }} />
            <h3 className="fcal__detail-title">{detail.title}</h3>
            <p className="fcal__detail-when">
              {parseIsoDate(detail.event_date)?.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
              {detail.all_day ? " · All day" : detail.start_time ? ` · ${formatTime12(detail.start_time)}` : ""}
            </p>
            <dl className="fcal__detail-meta">
              <dt>Calendar</dt><dd>{detail.assignee_name}</dd>
              <dt>Created by</dt><dd>{detail.created_by_name}</dd>
              {detail.amount && <><dt>Amount</dt><dd>{detail.amount}</dd></>}
            </dl>
            {detail.description && <p className="fcal__detail-desc">{detail.description}</p>}
            {detail.tier && <RiskBadge tier={detail.tier} size="md" />}
            {showMsg && detail.message && (
              <div className="fcal__detail-message">
                <div className="eyebrow" style={{ marginBottom: "0.35rem" }}>Original message</div>
                <p>&ldquo;{detail.message}&rdquo;</p>
              </div>
            )}
            <div className="fcal__detail-actions">
              {detail.source === "document" && detail.message && (
                <button type="button" className="btn btn-secondary" onClick={() => setShowMsg((v) => !v)}>
                  {showMsg ? "Hide message" : "Show message"}
                </button>
              )}
              {detail.source === "document" && (
                <button type="button" className="btn btn-secondary" onClick={() => router.push("/history")}>View scan</button>
              )}
              {detail.source === "custom" && detail.entry_id && (
                <button type="button" className="btn btn-secondary" onClick={() => openEdit(detail)}>Edit</button>
              )}
            </div>
          </div>
        </>
      )}

      {modal && (
        <>
          <div className="fcal__backdrop" onClick={() => setModal(null)} aria-hidden />
          <form className="fcal__modal card" onSubmit={saveEvent} role="dialog">
            <div className="fcal__modal-head">
              <h3>{modal === "create" ? "New event" : "Edit event"}</h3>
              <button type="button" className="fcal__detail-close" aria-label="Close" onClick={() => setModal(null)}><X size={18} /></button>
            </div>
            <label className="fcal__field"><span>Title</span><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></label>
            <label className="fcal__field"><span>Date</span><input type="date" value={form.event_date} onChange={(e) => setForm({ ...form, event_date: e.target.value })} required /></label>
            <label className="fcal__field fcal__field--row">
              <input type="checkbox" checked={form.all_day} onChange={(e) => setForm({ ...form, all_day: e.target.checked })} />
              <span>All day</span>
            </label>
            {!form.all_day && (
              <div className="fcal__field-row">
                <label className="fcal__field"><span>Start</span><input type="time" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} /></label>
                <label className="fcal__field"><span>End</span><input type="time" value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })} /></label>
              </div>
            )}
            <label className="fcal__field"><span>Notes</span><textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} /></label>
            <p className="fcal__shared-note"><Users size={14} aria-hidden /> Shared with your whole household.</p>
            {error && <p className="fcal__form-error">{error}</p>}
            <div className="fcal__modal-actions">
              {modal === "edit" && (
                <button type="button" className="btn btn-secondary fcal__delete" disabled={busy} onClick={removeEvent}>
                  <Trash2 size={16} aria-hidden /> Delete
                </button>
              )}
              <button type="button" className="btn btn-secondary" onClick={() => setModal(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
            </div>
          </form>
        </>
      )}
    </div>
  );
}
