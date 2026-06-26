// GuardianPost API client — same-origin /api proxy.

const BASE = "/api";

export type Tier = "safe" | "caution" | "scam";

export interface User {
  id: number;
  name: string;
  role: "owner" | "member" | "senior" | "family";
  email?: string;
  household_id?: number | null;
  age_band?: string;
}

export function isOwner(u: User | null): boolean {
  return u?.role === "owner" || u?.role === "family";
}

export function isMember(u: User | null): boolean {
  return u?.role === "member" || u?.role === "senior";
}

/** Any logged-in household user (owner or member) — both can scan, learn, and use calendar. */
export function isHouseholdUser(u: User | null): boolean {
  return isOwner(u) || isMember(u);
}

export interface Signal {
  id: string;
  label: string;
  reason: string;
  weight: number;
}

export interface BillLine {
  label: string;
  amount: string;
  note: string;
}

export interface BillBreakdown {
  summary: string;
  line_items: BillLine[];
  dispute_hint?: string | null;
  is_likely_legitimate: boolean;
}

export interface Assessment {
  score: number;
  tier: Tier;
  signals: Signal[];
  explanation: string;
  advice: string[];
  action_steps: string[];
  bill_breakdown?: BillBreakdown | null;
  explanation_source: "template" | "llm";
}

export interface SimilarDoc {
  document_id: number;
  doc_type: string;
  sender: string | null;
  tier: Tier;
  score: number;
  created_at: string;
  shared_signals: string[];
  message: string;
}

export interface DocumentItem {
  id: number;
  owner_id: number;
  uploaded_by_id: number;
  doc_type: string;
  sender: string | null;
  amount: string | null;
  due_date: string | null;
  redacted_text: string;
  redacted_pii: string[];
  created_at: string;
  assessment: Assessment | null;
  similar: SimilarDoc[];
}

/** Personal check history — owners see only their scans, not the whole household feed. */
export function personalDocuments(docs: DocumentItem[], user: User): DocumentItem[] {
  if (isOwner(user)) return docs.filter((d) => d.owner_id === user.id);
  return docs;
}

export interface CheckResult {
  score: number;
  tier: Tier;
  signals: Signal[];
  explanation: string;
  advice: string[];
  action_steps: string[];
  doc_type: string;
  sender: string | null;
  amount: string | null;
  due_date: string | null;
  bill_breakdown?: BillBreakdown | null;
  privacy_note: string;
  explanation_source: string;
  saved: boolean;
}

export interface AlertItem {
  id: number;
  document_id: number;
  severity: string;
  status: string;
  created_at: string;
  doc_type: string;
  sender: string | null;
  tier: Tier;
  score: number;
}

export interface FamilyFeed {
  documents: DocumentItem[];
  alerts: AlertItem[];
}

export interface CalendarEvent {
  document_id: number;
  title: string;
  due_date: string;
  amount: string | null;
  tier: Tier;
  doc_type: string;
}

export interface CalendarFeedItem {
  id: string;
  title: string;
  description: string;
  event_date: string;
  start_time?: string | null;
  end_time?: string | null;
  all_day: boolean;
  source: "document" | "custom";
  kind: string;
  visibility: string;
  tier?: Tier | null;
  amount?: string | null;
  color: string;
  assignee_id: number;
  assignee_name: string;
  created_by_id: number;
  created_by_name: string;
  document_id?: number | null;
  entry_id?: number | null;
  message?: string | null;
}

export interface CalendarPerson {
  id: number;
  name: string;
  role: string;
  color: string;
}

export interface NotificationItem {
  id: number;
  channel: string;
  subject: string;
  body: string;
  document_id: number | null;
  created_at: string;
}

export interface InboxItem {
  id: string;
  kind: "scan" | "training" | "drill" | "household" | string;
  title: string;
  body: string;
  href: string;
  tier?: Tier | null;
  unread: boolean;
  archived?: boolean;
  created_at: string;
}

export interface ShareSummary {
  subject: string;
  body: string;
  sms_body: string;
}

export interface DrillMember {
  id: number;
  name: string;
  age_band: string;
}

export interface DrillType {
  id: string;
  label: string;
}

export interface SimulationItem {
  id: number;
  senior_name: string;
  scam_type: string;
  message: string;
  response: string;
  created_at: string;
}

export interface ScamGalleryItem {
  id: string;
  title: string;
  icon: string;
  example: string;
  red_flags: string[];
  tier: Tier;
}

export interface TrendingScam {
  id: string;
  title: string;
  region: string;
  severity: string;
  summary: string;
  signs: string[];
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
}

export interface QuizResult {
  score: number;
  total: number;
  percent: number;
  feedback: { id: string; correct: boolean; explanation: string }[];
}

export type AgeBand = "all" | "kids" | "teens" | "adults" | "seniors" | "family";

export interface Course {
  id: string;
  title: string;
  icon: string;
  age_band: AgeBand;
  level: string;
  duration_min: number;
  description: string;
  lesson_ids: string[];
  tags: string[];
}

export interface LessonSection {
  heading: string;
  body: string;
  example?: string | null;
}

export interface Lesson {
  id: string;
  course_id?: string | null;
  title: string;
  age_band: AgeBand;
  duration_min: number;
  intro?: string | null;
  objectives?: string[];
  sections: LessonSection[];
  key_takeaway: string;
  recap?: string[];
  source: string;
}

export interface TriageMessage {
  id: string;
  channel: string;
  sender: string;
  text: string;
  label: "scam" | "safe";
  difficulty: number;
  red_flags: string[];
  why: string;
}

export interface Game {
  id: string;
  title: string;
  type: "scenario_quiz" | "red_flag_hunt" | "match_pairs" | "inbox_triage";
  age_band: AgeBand;
  icon: string;
  scenario?: string;
  options?: string[];
  correct?: number;
  prompt?: string;
  content?: string;
  flags?: string[];
  pairs?: { left: string; right: string }[];
  messages?: TriageMessage[];
  explanation: string;
  source: string;
}

export interface DynamicQuizQuestion {
  id: string;
  question: string;
  options: string[];
  correct: number;
  explanation: string;
  source: string;
}

function readCookie(name: string): string {
  if (typeof document === "undefined") return "";
  const match = document.cookie.split("; ").find((row) => row.startsWith(name + "="));
  return match ? decodeURIComponent(match.split("=")[1]) : "";
}

async function handle<T>(res: Response, opts?: { authRedirect?: boolean }): Promise<T> {
  const authRedirect = opts?.authRedirect ?? true;
  if (!res.ok) {
    // A 401 normally means an expired/absent session, so redirect to sign in.
    // Login endpoints opt out (authRedirect: false): there a 401 is bad
    // credentials, and we want to surface the backend's message instead.
    if (res.status === 401 && authRedirect) {
      if (typeof window !== "undefined") window.location.href = "/?session_expired=1";
      throw new Error("Your session expired. Redirecting to sign in…");
    }
    let detail = res.statusText;
    try {
      const body = await res.json();
      detail = body.detail || detail;
    } catch {
      /* ignore */
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export async function login(email: string, password: string): Promise<User> {
  const res = await fetch(`${BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ email, password }),
  });
  return handle<User>(res, { authRedirect: false });
}

export async function loginLegacy(name: string, pin: string): Promise<User> {
  const res = await fetch(`${BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ name, pin }),
  });
  return handle<User>(res, { authRedirect: false });
}

export async function signup(params: {
  email: string;
  password: string;
  name: string;
  household_name?: string;
}): Promise<User> {
  const res = await fetch(`${BASE}/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(params),
  });
  return handle<User>(res);
}

export async function forgotPassword(email: string): Promise<{ ok: boolean; message: string; demo_reset_url?: string }> {
  const res = await fetch(`${BASE}/auth/forgot-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ email }),
  });
  return handle(res);
}

export async function resetPassword(token: string, newPassword: string): Promise<{ ok: boolean; message: string }> {
  const res = await fetch(`${BASE}/auth/reset-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ token, new_password: newPassword }),
  });
  return handle(res);
}

export interface HouseholdMember {
  id: number;
  name: string;
  email: string;
  age_band: string;
  is_active: boolean;
  created_at: string;
}

export interface HouseholdOverview {
  household_id: number;
  household_name: string;
  owner: { id: number; name: string; email: string };
  members: {
    member_id: number;
    name: string;
    email: string;
    age_band: string;
    checks_total: number;
    tiers: { safe: number; caution: number; scam: number };
    avg_score: number;
    quiz_count: number;
    avg_quiz_percent: number | null;
    games_played: number;
    last_active: string;
  }[];
  owner_stats: HouseholdOverview["members"][0];
  aggregated: {
    checks_total: number;
    tiers: { safe: number; caution: number; scam: number };
    member_count: number;
    slots_remaining: number;
  };
  recent_events: {
    id: number;
    event_type: string;
    summary: string;
    actor_id: number;
    payload: Record<string, unknown>;
    created_at: string;
  }[];
}

export async function householdOverview(): Promise<HouseholdOverview> {
  const res = await fetch(`${BASE}/household/overview`, { credentials: "include" });
  return handle<HouseholdOverview>(res);
}

export async function listHouseholdMembers(): Promise<HouseholdMember[]> {
  const res = await fetch(`${BASE}/household/members`, { credentials: "include" });
  return handle<HouseholdMember[]>(res);
}

export async function createHouseholdMember(body: {
  name: string;
  email: string;
  password: string;
  age_band?: string;
}): Promise<HouseholdMember> {
  const res = await fetch(`${BASE}/household/members`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": readCookie("ls_csrf") },
    body: JSON.stringify(body),
  });
  return handle<HouseholdMember>(res);
}

export async function deleteHouseholdMember(id: number): Promise<void> {
  const res = await fetch(`${BASE}/household/members/${id}`, {
    method: "DELETE",
    credentials: "include",
    headers: { "X-CSRF-Token": readCookie("ls_csrf") },
  });
  if (!res.ok) await handle(res);
}

export async function resetMemberPassword(id: number, newPassword: string): Promise<void> {
  const res = await fetch(`${BASE}/household/members/${id}/reset-password`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": readCookie("ls_csrf") },
    body: JSON.stringify({ new_password: newPassword }),
  });
  await handle<{ ok: boolean }>(res);
}

export async function askAboutDocument(docId: number, question: string): Promise<string> {
  const res = await fetch(`${BASE}/documents/${docId}/ask`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": readCookie("ls_csrf") },
    body: JSON.stringify({ question }),
  });
  const data = await handle<{ answer: string }>(res);
  return data.answer;
}

export async function changeMyPassword(currentPassword: string, newPassword: string): Promise<void> {
  const res = await fetch(`${BASE}/auth/change-password`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": readCookie("ls_csrf") },
    body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
  });
  await handle<{ ok: boolean }>(res);
}

export async function recordGameComplete(
  gameId: string,
  title: string,
  gameType: string,
  result?: { score?: number; accuracy?: number },
): Promise<void> {
  await fetch(`${BASE}/content/game/complete`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": readCookie("ls_csrf") },
    body: JSON.stringify({ game_id: gameId, title, game_type: gameType, ...result }),
  });
}

export interface AnalysisInference {
  source: string;
  composite_risk_score: number;
  risk_level: string;
  summary: string;
  scam_patterns: string[];
  issues_summary: string[];
  vulnerabilities: string[];
  recommendations: string[];
  outlook: string;
}

export interface CacheMeta {
  generated_at?: string | null;
  fresh?: boolean;
}

export interface UserAnalysis {
  user_id: number;
  name: string;
  email: string;
  role: string;
  age_band: string;
  _cache?: CacheMeta;
  metrics: Record<string, unknown> & {
    checks_total?: number;
    tiers?: { safe: number; caution: number; scam: number };
    avg_score?: number;
    risk_trend?: string;
    quiz_count?: number;
    avg_quiz_percent?: number | null;
    games_played?: number;
    drills_passed?: number;
    drills_failed?: number;
    drill_pass_rate?: number | null;
  };
  top_signals: { id: string; label: string; count: number }[];
  issues_faced: { category: string; count: number; max_score: number; tier_mix: Record<string, number> }[];
  recent_checks: { document_id: number; doc_type: string; tier: Tier; score: number; created_at: string }[];
  inference: AnalysisInference;
}

export interface HouseholdAnalysis {
  household_id: number;
  household_name: string;
  _cache?: CacheMeta;
  profiles: UserAnalysis[];
  household_inference: {
    source: string;
    composite_risk_score: number;
    risk_level: string;
    summary: string;
    member_highlights?: { name: string; risk_level: string; composite_risk_score: number }[];
    recommendations: string[];
    outlook?: string;
  };
}

export async function myAnalysis(): Promise<UserAnalysis> {
  const res = await fetch(`${BASE}/analysis/me`, { credentials: "include" });
  return handle<UserAnalysis>(res);
}

export async function householdAnalysis(): Promise<HouseholdAnalysis> {
  const res = await fetch(`${BASE}/analysis/household`, { credentials: "include" });
  return handle<HouseholdAnalysis>(res);
}

export async function memberAnalysis(userId: number): Promise<UserAnalysis> {
  const res = await fetch(`${BASE}/analysis/user/${userId}`, { credentials: "include" });
  return handle<UserAnalysis>(res);
}

function csrfPost(path: string) {
  return fetch(`${BASE}${path}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": readCookie("ls_csrf") },
    body: "{}",
  });
}

export async function refreshMyAnalysis(): Promise<UserAnalysis> {
  return handle<UserAnalysis>(await csrfPost("/analysis/me/refresh"));
}

export async function refreshHouseholdAnalysis(): Promise<HouseholdAnalysis> {
  return handle<HouseholdAnalysis>(await csrfPost("/analysis/household/refresh"));
}

export async function refreshMemberAnalysis(userId: number): Promise<UserAnalysis> {
  return handle<UserAnalysis>(await csrfPost(`/analysis/user/${userId}/refresh`));
}

export async function logout(): Promise<void> {
  await fetch(`${BASE}/auth/logout`, {
    method: "POST",
    credentials: "include",
    headers: { "X-CSRF-Token": readCookie("ls_csrf") },
  });
}

export async function me(): Promise<User | null> {
  const res = await fetch(`${BASE}/auth/me`, { credentials: "include" });
  if (res.status === 401) return null;
  if (!res.ok) return null;
  return (await res.json()) as User;
}

export async function guestCheck(text: string): Promise<CheckResult> {
  const res = await fetch(`${BASE}/check/guest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ text }),
  });
  return handle<CheckResult>(res);
}

export async function uploadDocument(params: {
  text?: string;
  ownerName?: string;
  file?: File | null;
}): Promise<DocumentItem> {
  const form = new FormData();
  if (params.text) form.append("text", params.text);
  if (params.ownerName) form.append("owner_name", params.ownerName);
  if (params.file) form.append("file", params.file);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  try {
    const res = await fetch(`${BASE}/documents`, {
      method: "POST",
      credentials: "include",
      headers: { "X-CSRF-Token": readCookie("ls_csrf") },
      body: form,
      signal: controller.signal,
    });
    return handle<DocumentItem>(res);
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error("Analysis timed out. Please try again or paste the text instead.");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function listDocuments(): Promise<DocumentItem[]> {
  const res = await fetch(`${BASE}/documents`, { credentials: "include" });
  return handle<DocumentItem[]>(res);
}

export async function familyFeed(): Promise<FamilyFeed> {
  const res = await fetch(`${BASE}/family/feed`, { credentials: "include" });
  return handle<FamilyFeed>(res);
}


export async function updateAlertStatus(alertId: number, status: string): Promise<void> {
  const qs = new URLSearchParams({ status });
  await fetch(`${BASE}/alerts/${alertId}?${qs.toString()}`, {
    method: "PATCH",
    credentials: "include",
    headers: { "X-CSRF-Token": readCookie("ls_csrf") },
  });
}

export async function sendReminder(alertId: number): Promise<NotificationItem> {
  const res = await fetch(`${BASE}/alerts/${alertId}/remind`, {
    method: "POST",
    credentials: "include",
    headers: { "X-CSRF-Token": readCookie("ls_csrf") },
  });
  return handle<NotificationItem>(res);
}

export async function listNotifications(): Promise<NotificationItem[]> {
  const res = await fetch(`${BASE}/alerts/notifications`, { credentials: "include" });
  return handle<NotificationItem[]>(res);
}

export async function inboxFeed(view: "active" | "archived" = "active"): Promise<InboxItem[]> {
  const res = await fetch(`${BASE}/alerts/inbox?view=${view}`, { credentials: "include" });
  return handle<InboxItem[]>(res);
}

export async function archiveInboxItem(itemId: string, archived = true): Promise<void> {
  await fetch(`${BASE}/alerts/inbox/archive`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": readCookie("ls_csrf") },
    body: JSON.stringify({ item_id: itemId, archived }),
  });
}

export async function clearInbox(): Promise<{ ok: boolean; cleared: number }> {
  const res = await fetch(`${BASE}/alerts/inbox/clear`, {
    method: "POST",
    credentials: "include",
    headers: { "X-CSRF-Token": readCookie("ls_csrf") },
  });
  return handle<{ ok: boolean; cleared: number }>(res);
}

export async function markInboxSeen(): Promise<{ ok: boolean; marked: number }> {
  const res = await fetch(`${BASE}/alerts/inbox/mark-seen`, {
    method: "POST",
    credentials: "include",
    headers: { "X-CSRF-Token": readCookie("ls_csrf") },
  });
  return handle<{ ok: boolean; marked: number }>(res);
}

export async function shareSummary(documentId: number): Promise<ShareSummary> {
  const res = await fetch(`${BASE}/alerts/share/${documentId}`, { credentials: "include" });
  return handle<ShareSummary>(res);
}

export async function calendarEvents(): Promise<CalendarEvent[]> {
  const res = await fetch(`${BASE}/calendar`, { credentials: "include" });
  return handle<CalendarEvent[]>(res);
}

export async function calendarFeed(): Promise<CalendarFeedItem[]> {
  const res = await fetch(`${BASE}/calendar/feed`, { credentials: "include" });
  return handle<CalendarFeedItem[]>(res);
}

export async function calendarPeople(): Promise<CalendarPerson[]> {
  const res = await fetch(`${BASE}/calendar/people`, { credentials: "include" });
  return handle<CalendarPerson[]>(res);
}

export async function createCalendarEntry(body: {
  title: string;
  event_date: string;
  description?: string;
  start_time?: string | null;
  end_time?: string | null;
  all_day?: boolean;
  visibility?: "private" | "household";
  color?: string | null;
  kind?: string;
  document_id?: number | null;
}): Promise<CalendarFeedItem> {
  const res = await fetch(`${BASE}/calendar/entries`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": readCookie("ls_csrf") },
    body: JSON.stringify(body),
  });
  return handle<CalendarFeedItem>(res);
}

export async function updateCalendarEntry(
  id: number,
  body: Partial<{
    title: string;
    event_date: string;
    description: string;
    start_time: string | null;
    end_time: string | null;
    all_day: boolean;
    visibility: "private" | "household";
    color: string;
  }>
): Promise<CalendarFeedItem> {
  const res = await fetch(`${BASE}/calendar/entries/${id}`, {
    method: "PATCH",
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": readCookie("ls_csrf") },
    body: JSON.stringify(body),
  });
  return handle<CalendarFeedItem>(res);
}

export async function deleteCalendarEntry(id: number): Promise<void> {
  const res = await fetch(`${BASE}/calendar/entries/${id}`, {
    method: "DELETE",
    credentials: "include",
    headers: { "X-CSRF-Token": readCookie("ls_csrf") },
  });
  if (!res.ok) await handle(res);
}

export async function trendingScams(): Promise<TrendingScam[]> {
  const res = await fetch(`${BASE}/content/trending-scams`, { credentials: "include" });
  return handle<TrendingScam[]>(res);
}

export async function scamGallery(): Promise<ScamGalleryItem[]> {
  const res = await fetch(`${BASE}/content/scam-gallery`, { credentials: "include" });
  return handle<ScamGalleryItem[]>(res);
}

export async function quizQuestions(ageBand?: AgeBand): Promise<QuizQuestion[]> {
  const qs = ageBand && ageBand !== "all" ? `?age_band=${ageBand}` : "";
  const res = await fetch(`${BASE}/content/quiz${qs}`, { credentials: "include" });
  return handle<QuizQuestion[]>(res);
}

export async function submitQuiz(answers: Record<string, number>): Promise<QuizResult> {
  const res = await fetch(`${BASE}/content/quiz/submit`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": readCookie("ls_csrf") },
    body: JSON.stringify({ answers }),
  });
  return handle<QuizResult>(res);
}

export async function listCourses(ageBand?: AgeBand): Promise<Course[]> {
  const qs = ageBand && ageBand !== "all" ? `?age_band=${ageBand}` : "";
  const res = await fetch(`${BASE}/content/courses${qs}`, { credentials: "include" });
  return handle<Course[]>(res);
}

export async function listLessons(params?: { courseId?: string; ageBand?: AgeBand }): Promise<Lesson[]> {
  const q = new URLSearchParams();
  if (params?.courseId) q.set("course_id", params.courseId);
  if (params?.ageBand && params.ageBand !== "all") q.set("age_band", params.ageBand);
  const qs = q.toString() ? `?${q}` : "";
  const res = await fetch(`${BASE}/content/lessons${qs}`, { credentials: "include" });
  return handle<Lesson[]>(res);
}

export async function listGames(ageBand?: AgeBand): Promise<Game[]> {
  const qs = ageBand && ageBand !== "all" ? `?age_band=${ageBand}` : "";
  const res = await fetch(`${BASE}/content/games${qs}`, { credentials: "include" });
  return handle<Game[]>(res);
}

export async function generateLesson(topic: string, ageBand: AgeBand): Promise<Lesson> {
  const res = await fetch(`${BASE}/content/generate/lesson`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": readCookie("ls_csrf") },
    body: JSON.stringify({ topic, age_band: ageBand }),
  });
  return handle<Lesson>(res);
}

export async function generateGame(ageBand: AgeBand, gameType = "scenario_quiz"): Promise<Game> {
  const res = await fetch(`${BASE}/content/generate/game`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": readCookie("ls_csrf") },
    body: JSON.stringify({ age_band: ageBand, game_type: gameType }),
  });
  return handle<Game>(res);
}

export async function generateQuiz(
  ageBand: AgeBand,
  topic?: string,
  count = 5
): Promise<{ questions: DynamicQuizQuestion[]; llm_enabled: boolean }> {
  const res = await fetch(`${BASE}/content/generate/quiz`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": readCookie("ls_csrf") },
    body: JSON.stringify({ age_band: ageBand, topic, count }),
  });
  return handle(res);
}

export async function submitDynamicQuiz(
  questions: DynamicQuizQuestion[],
  answers: Record<string, number>
): Promise<QuizResult> {
  const res = await fetch(`${BASE}/content/quiz/submit-dynamic`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": readCookie("ls_csrf") },
    body: JSON.stringify({ questions, answers }),
  });
  return handle<QuizResult>(res);
}

export async function simulationDrillTypes(): Promise<DrillType[]> {
  const res = await fetch(`${BASE}/simulate/types`, { credentials: "include" });
  return handle<DrillType[]>(res);
}

export async function simulationMembers(): Promise<DrillMember[]> {
  const res = await fetch(`${BASE}/simulate/members`, { credentials: "include" });
  return handle<DrillMember[]>(res);
}

export async function sendSimulation(seniorName: string, scamType: string): Promise<SimulationItem> {
  const res = await fetch(`${BASE}/simulate/send`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": readCookie("ls_csrf") },
    body: JSON.stringify({ senior_name: seniorName, scam_type: scamType }),
  });
  return handle<SimulationItem>(res);
}

export async function pendingSimulations(): Promise<SimulationItem[]> {
  const res = await fetch(`${BASE}/simulate/pending`, { credentials: "include" });
  return handle<SimulationItem[]>(res);
}

export async function respondSimulation(id: number, passed: boolean): Promise<void> {
  const qs = new URLSearchParams({ passed: String(passed) });
  await fetch(`${BASE}/simulate/${id}/respond?${qs.toString()}`, {
    method: "POST",
    credentials: "include",
    headers: { "X-CSRF-Token": readCookie("ls_csrf") },
  });
}

export async function simulationHistory(): Promise<SimulationItem[]> {
  const res = await fetch(`${BASE}/simulate/history`, { credentials: "include" });
  return handle<SimulationItem[]>(res);
}

export async function healthz(): Promise<Record<string, unknown>> {
  const res = await fetch(`${BASE}/healthz`, { credentials: "include" });
  return handle(res);
}
