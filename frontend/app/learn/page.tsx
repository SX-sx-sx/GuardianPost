"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthenticatedLayout } from "@/components/AuthenticatedLayout";
import { AcademyGame } from "@/components/AcademyGame";
import { RiskBadge } from "@/components/RiskBadge";
import { CardSkeleton } from "@/components/Skeleton";
import {
  AgeBand,
  Course,
  DynamicQuizQuestion,
  Game,
  Lesson,
  QuizQuestion,
  QuizResult,
  ScamGalleryItem,
  User,
  generateGame,
  generateLesson,
  generateQuiz,
  listCourses,
  listGames,
  listLessons,
  me,
  quizQuestions,
  scamGallery,
  submitDynamicQuiz,
  submitQuiz,
} from "@/lib/api";

const AGE_BANDS: { id: AgeBand; label: string; icon: string }[] = [
  { id: "all", label: "Everyone", icon: "✨" },
  { id: "kids", label: "Kids 8–12", icon: "🧒" },
  { id: "teens", label: "Teens 13–17", icon: "🧑" },
  { id: "adults", label: "Adults", icon: "👤" },
  { id: "seniors", label: "Seniors 65+", icon: "👴" },
  { id: "family", label: "Families", icon: "👨‍👩‍👧" },
];

type Tab = "courses" | "lessons" | "games" | "gallery";

const GAME_TYPE_LABEL: Record<string, string> = {
  inbox_triage: "⏱ timed game",
  scenario_quiz: "scenario",
  red_flag_hunt: "spot the flags",
  match_pairs: "match-up",
};
const gameTypeLabel = (t: string) => GAME_TYPE_LABEL[t] ?? t.replace(/_/g, " ");

export default function LearnPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [ageBand, setAgeBand] = useState<AgeBand>("all");
  const [tab, setTab] = useState<Tab>("courses");

  const [courses, setCourses] = useState<Course[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [games, setGames] = useState<Game[]>([]);
  const [gallery, setGallery] = useState<ScamGalleryItem[]>([]);
  const [activeCourse, setActiveCourse] = useState<Course | null>(null);
  const [activeLesson, setActiveLesson] = useState<Lesson | null>(null);
  const [activeGame, setActiveGame] = useState<Game | null>(null);

  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [dynamicQuestions, setDynamicQuestions] = useState<DynamicQuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<QuizResult | null>(null);
  const [aiLesson, setAiLesson] = useState<Lesson | null>(null);
  const [lessonTopic, setLessonTopic] = useState("");
  const [quizTopic, setQuizTopic] = useState("");
  const [busy, setBusy] = useState("");
  const [llmNote, setLlmNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [playingQuiz, setPlayingQuiz] = useState(false);
  const [studyKey, setStudyKey] = useState(0);

  // Reshuffle the study deck so the order is fresh on every visit.
  const shuffleStudyDeck = useCallback(() => {
    setGallery((g) => [...g].sort(() => Math.random() - 0.5));
    setStudyKey((k) => k + 1);
  }, []);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    const band = ageBand === "all" ? undefined : ageBand;
    try {
      const [c, l, g, gal, q] = await Promise.all([
        listCourses(band),
        listLessons({ ageBand: band }),
        listGames(band),
        scamGallery(),
        quizQuestions(band),
      ]);
      if (signal?.aborted) return;
      setCourses(c);
      setLessons(l);
      setGames(g);
      setGallery(gal);
      setQuestions(q);
      setActiveCourse(null);
      setActiveLesson(null);
      setActiveGame(null);
      setResult(null);
      setAnswers({});
      setDynamicQuestions([]);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [ageBand]);

  useEffect(() => {
    me().then(setUser);
    const controller = new AbortController();
    load(controller.signal).catch(() => {});
    return () => controller.abort();
  }, [load]);

  async function onGenerateLesson() {
    if (!user) {
      router.push("/");
      return;
    }
    setBusy("lesson");
    try {
      const topic = lessonTopic.trim() || "online scams";
      setAiLesson(await generateLesson(topic, ageBand === "all" ? "kids" : ageBand));
      setLessonTopic("");
    } finally {
      setBusy("");
    }
  }

  async function onGenerateGame(type: string) {
    if (!user) {
      router.push("/");
      return;
    }
    setBusy("game");
    try {
      setActiveGame(await generateGame(ageBand === "all" ? "all" : ageBand, type));
    } finally {
      setBusy("");
    }
  }

  async function onGenerateQuiz() {
    if (!user) {
      router.push("/");
      return;
    }
    setBusy("quiz");
    setResult(null);
    setAnswers({});
    try {
      const res = await generateQuiz(ageBand === "all" ? "all" : ageBand, quizTopic.trim() || undefined, 5);
      setDynamicQuestions(res.questions);
      setLlmNote(res.llm_enabled ? "Generated via hybrid AI (Ollama / OpenRouter)" : "Generated from our scenario library");
      setTab("games");
      setPlayingQuiz(true);
    } finally {
      setBusy("");
    }
  }

  async function finishQuiz() {
    const items = quizItems || questions;
    if (items.length > 0 && Object.keys(answers).length < items.length) return;
    if (dynamicQuestions.length) {
      setResult(await submitDynamicQuiz(dynamicQuestions, answers));
    } else {
      setResult(await submitQuiz(answers));
    }
  }

  function quizSubmitButton(
    items: { id: string }[],
    ans: Record<string, number>,
    u: typeof user,
    onSubmit: () => void,
  ) {
    const allAnswered = items.length > 0 && Object.keys(ans).length >= items.length;
    return (
      <button type="button" className="btn btn-primary btn-block" onClick={onSubmit} disabled={!u || !allAnswered}>
        {!u ? "Sign in to submit" : !allAnswered ? "Answer all questions to continue" : "See my score"}
      </button>
    );
  }

  const quizItems = dynamicQuestions.length
    ? dynamicQuestions.map((q) => ({ id: q.id, question: q.question, options: q.options, correct: q.correct, explanation: q.explanation }))
    : null;

  return (
    <AuthenticatedLayout
      user={user}
      userName={user?.name}
      activePath="/learn"
      shellClass="academy-shell"
      header={
      <header className="academy-hero">
        <div className="eyebrow">GuardianPost Academy</div>
        <h1 className="font-display" style={{ fontSize: "clamp(1.6rem, 3vw, 2.2rem)", margin: "0.35rem 0" }}>
          Learn to spot scams — together, at every age
        </h1>
        <p style={{ color: "var(--text-muted)", maxWidth: 640, margin: 0 }}>
          Courses, lessons, games and quizzes tailored to kids, teens, adults, seniors and whole families. Generate fresh content on demand.
        </p>
      </header>
      }
    >

      <div className="age-band-row">
        {AGE_BANDS.map((b) => (
          <button
            key={b.id}
            type="button"
            className={`age-band-chip${ageBand === b.id ? " is-active" : ""}`}
            onClick={() => setAgeBand(b.id)}
          >
            {b.icon} {b.label}
          </button>
        ))}
      </div>

      <div className="academy-tabs">
        {(["courses", "lessons", "games", "gallery"] as Tab[]).map((t) => (
          <button key={t} type="button" className={`btn ${tab === t ? "btn-primary" : "btn-secondary"}`} onClick={() => { setTab(t); setActiveCourse(null); setActiveLesson(null); setActiveGame(null); setPlayingQuiz(false); if (t === "gallery") shuffleStudyDeck(); }}>
            {t === "courses" && "📚 Courses"}
            {t === "lessons" && "📖 Lessons"}
            {t === "games" && "🎮 Games"}
            {t === "gallery" && "🗂️ Study deck"}
          </button>
        ))}
      </div>

      {!user && (
        <p className="card" style={{ padding: "0.75rem 1rem", marginBottom: "1rem", fontSize: "0.92rem" }}>
          Browsing is open to everyone. <button type="button" className="btn btn-primary" style={{ marginLeft: "0.5rem" }} onClick={() => router.push("/")}>Sign in</button> to save progress and generate AI content.
        </p>
      )}

      {tab === "courses" && !activeCourse && loading && (
        <div className="academy-grid">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      )}

      {tab === "courses" && !activeCourse && !loading && (
        <div className="academy-grid">
          {courses.map((c) => (
            <button key={c.id} type="button" className="academy-card card" onClick={() => { setActiveCourse(c); listLessons({ courseId: c.id }).then(setLessons); setTab("lessons"); }}>
              <span style={{ fontSize: "2rem" }}>{c.icon}</span>
              <strong>{c.title}</strong>
              <span className="chip">{c.level}</span>
              <span style={{ color: "var(--text-muted)", fontSize: "0.9rem" }}>{c.duration_min} min · {c.lesson_ids.length} lessons</span>
              <p style={{ margin: 0, fontSize: "0.92rem", color: "var(--text-muted)", textAlign: "left" }}>{c.description}</p>
            </button>
          ))}
        </div>
      )}

      {tab === "lessons" && (
        <div style={{ display: "grid", gap: "1rem" }}>
          {user && (
            <div className="card" style={{ padding: "1rem" }}>
              <div className="eyebrow">✨ AI lesson generator</div>
              <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginTop: "0.5rem" }}>
                <input className="input" style={{ flex: 1, minWidth: 200 }} placeholder="Topic e.g. fake Fortnite prizes" value={lessonTopic} onChange={(e) => setLessonTopic(e.target.value)} />
                <button type="button" className="btn btn-primary" disabled={busy === "lesson"} onClick={onGenerateLesson}>
                  {busy === "lesson" ? "Generating…" : "Generate lesson"}
                </button>
              </div>
              <p style={{ margin: "0.5rem 0 0", fontSize: "0.82rem", color: "var(--text-muted)" }}>
                Hybrid AI: local Ollama for structured lessons, OpenRouter for speed — templates if both are off.
              </p>
            </div>
          )}

          {aiLesson && (
            <LessonView lesson={aiLesson} onClose={() => setAiLesson(null)} badge={aiLesson.source === "ai" ? "AI generated" : "Dynamic"} />
          )}

          {activeLesson ? (
            <LessonView lesson={activeLesson} onClose={() => setActiveLesson(null)} />
          ) : (
            <div style={{ display: "grid", gap: "0.65rem" }}>
              {lessons.map((l) => (
                <button key={l.id} type="button" className="card academy-lesson-row" onClick={() => setActiveLesson(l)}>
                  <span>{l.title}</span>
                  <span style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>{l.duration_min} min</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "games" && (
        <div style={{ display: "grid", gap: "1rem" }}>
          {user && (
            <div className="card" style={{ padding: "1rem", display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              <button type="button" className="btn btn-primary" disabled={busy === "game"} onClick={() => onGenerateGame("scenario_quiz")}>
                {busy === "game" ? "…" : "✨ New scenario game"}
              </button>
              <button type="button" className="btn btn-secondary" disabled={busy === "game"} onClick={() => onGenerateGame("red_flag_hunt")}>
                ✨ New red-flag hunt
              </button>
            </div>
          )}

          {playingQuiz ? (
            <div style={{ display: "grid", gap: "1rem" }}>
              <button type="button" className="btn btn-secondary" style={{ justifySelf: "start" }} onClick={() => { setPlayingQuiz(false); setResult(null); setAnswers({}); setDynamicQuestions([]); }}>
                ← Back to games
              </button>
              {user && !result && (
                <div className="card" style={{ padding: "1rem" }}>
                  <div className="eyebrow">✨ AI quiz generator</div>
                  <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginTop: "0.5rem" }}>
                    <input className="input" style={{ flex: 1, minWidth: 200 }} placeholder="Optional topic" value={quizTopic} onChange={(e) => setQuizTopic(e.target.value)} />
                    <button type="button" className="btn btn-primary" disabled={busy === "quiz"} onClick={onGenerateQuiz}>
                      {busy === "quiz" ? "Generating…" : "Generate fresh quiz"}
                    </button>
                  </div>
                  {llmNote && <p style={{ margin: "0.5rem 0 0", fontSize: "0.82rem", color: "var(--text-muted)" }}>{llmNote}</p>}
                </div>
              )}
              {!result && (
                <>
                  {(quizItems || questions).map((q) => (
                    <div key={q.id} className="card" style={{ padding: "1rem" }}>
                      <p style={{ fontWeight: 650, margin: "0 0 0.6rem" }}>{q.question}</p>
                      {q.options.map((opt, i) => (
                        <label key={i} style={{ display: "flex", gap: "0.5rem", marginBottom: "0.35rem", cursor: "pointer" }}>
                          <input type="radio" name={q.id} checked={answers[q.id] === i} onChange={() => setAnswers({ ...answers, [q.id]: i })} />
                          {opt}
                        </label>
                      ))}
                    </div>
                  ))}
                  {quizSubmitButton(quizItems || questions, answers, user, finishQuiz)}
                </>
              )}
              {result && (
                <div className="card" style={{ padding: "1.5rem", textAlign: "center" }}>
                  <h2 className="font-display">{result.percent}% — {result.score}/{result.total}</h2>
                  <div style={{ textAlign: "left", marginTop: "1rem" }}>
                    {result.feedback.map((f) => (
                      <p key={f.id} style={{ color: f.correct ? "var(--safe)" : "var(--scam)", marginBottom: "0.5rem" }}>
                        {f.correct ? "✓" : "✗"} {f.explanation}
                      </p>
                    ))}
                  </div>
                  <button type="button" className="btn btn-secondary" style={{ marginTop: "1rem" }} onClick={() => { setResult(null); setAnswers({}); setDynamicQuestions([]); load(); }}>
                    Try again
                  </button>
                </div>
              )}
            </div>
          ) : activeGame ? (
            <div style={{ display: "grid", gap: "0.75rem" }}>
              <button type="button" className="btn btn-secondary" style={{ justifySelf: "start" }} onClick={() => setActiveGame(null)}>
                ← Back to games
              </button>
              <AcademyGame game={activeGame} onDone={() => setActiveGame(null)} />
            </div>
          ) : loading ? (
            <div className="academy-grid">
              {[0, 1, 2, 3].map((i) => <CardSkeleton key={i} />)}
            </div>
          ) : (
            <div className="academy-grid">
              {games.map((g) => (
                <button key={g.id} type="button" className={`academy-card card${g.type === "inbox_triage" ? " academy-card--flagship" : ""}`} onClick={() => setActiveGame(g)}>
                  <span style={{ fontSize: "1.8rem" }}>{g.icon}</span>
                  <strong>{g.title}</strong>
                  <span className="chip">{gameTypeLabel(g.type)}</span>
                </button>
              ))}
              <button type="button" className="academy-card card" onClick={() => { setPlayingQuiz(true); setResult(null); setAnswers({}); setDynamicQuestions([]); }}>
                <span style={{ fontSize: "1.8rem" }}>❓</span>
                <strong>Quiz Challenge</strong>
                <span className="chip">scored quiz</span>
              </button>
            </div>
          )}
        </div>
      )}

      {tab === "gallery" && (
        <div style={{ display: "grid", gap: "1rem" }}>
          <div className="card" style={{ padding: "0.9rem 1.1rem", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
            <p style={{ margin: 0, color: "var(--text-muted)", fontSize: "0.92rem" }}>
              📇 Study deck — tap a card to flip it and reveal the verdict and red flags. Then put it to the test in <strong>Scam or Safe?</strong>
            </p>
            <button type="button" className="btn btn-primary" onClick={() => { setTab("games"); setActiveCourse(null); setActiveLesson(null); }}>
              🛡️ Play the game
            </button>
          </div>
          {loading ? (
            <div className="flashcard-grid">
              {[0, 1, 2, 3].map((i) => <CardSkeleton key={i} />)}
            </div>
          ) : (
            <div className="flashcard-grid" key={studyKey}>
              {gallery.map((g) => <Flashcard key={g.id} item={g} />)}
            </div>
          )}
        </div>
      )}
    </AuthenticatedLayout>
  );
}

function LessonView({ lesson, onClose, badge }: { lesson: Lesson; onClose: () => void; badge?: string }) {
  return (
    <article className="card lesson-view" style={{ padding: "1.5rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem", flexWrap: "wrap" }}>
        <div>
          {badge && <span className="chip" style={{ marginBottom: "0.35rem" }}>{badge}</span>}
          <h2 className="font-display" style={{ margin: "0.25rem 0" }}>{lesson.title}</h2>
          <span style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>📖 {lesson.duration_min} min read · {lesson.sections.length} parts</span>
        </div>
        <button type="button" className="btn btn-secondary" onClick={onClose}>Back</button>
      </div>

      {lesson.intro && (
        <p className="lesson-intro" style={{ marginTop: "1rem", fontSize: "1.05rem", lineHeight: 1.6 }}>{lesson.intro}</p>
      )}

      {lesson.objectives && lesson.objectives.length > 0 && (
        <div className="card" style={{ marginTop: "1rem", padding: "1rem", background: "var(--brand-soft, rgba(0,0,0,0.03))" }}>
          <div className="eyebrow">🎯 What you'll learn</div>
          <ul style={{ margin: "0.5rem 0 0", paddingLeft: "1.2rem", display: "grid", gap: "0.3rem" }}>
            {lesson.objectives.map((o, i) => <li key={i}>{o}</li>)}
          </ul>
        </div>
      )}

      {lesson.sections.map((s, i) => (
        <section key={i} style={{ marginTop: "1.5rem" }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: "0.5rem" }}>
            <span className="lesson-step" aria-hidden>{i + 1}</span>
            <h3 style={{ fontWeight: 750, color: "var(--brand-deep)", margin: 0, fontSize: "1.1rem" }}>{s.heading}</h3>
          </div>
          <p style={{ margin: "0.5rem 0 0", lineHeight: 1.65 }}>{s.body}</p>
          {s.example && (
            <blockquote className="lesson-example">
              <span className="eyebrow" style={{ fontSize: "0.7rem" }}>Example</span>
              <p style={{ margin: "0.25rem 0 0", fontStyle: "italic" }}>{s.example}</p>
            </blockquote>
          )}
        </section>
      ))}

      <div className="card" style={{ marginTop: "1.5rem", padding: "1rem", background: "var(--safe-bg)" }}>
        <strong>💡 Key takeaway:</strong> {lesson.key_takeaway}
      </div>

      {lesson.recap && lesson.recap.length > 0 && (
        <div style={{ marginTop: "1rem" }}>
          <div className="eyebrow">✅ Quick recap</div>
          <ul style={{ margin: "0.5rem 0 0", paddingLeft: "1.2rem", display: "grid", gap: "0.3rem" }}>
            {lesson.recap.map((r, i) => <li key={i}>{r}</li>)}
          </ul>
        </div>
      )}
    </article>
  );
}

function Flashcard({ item }: { item: ScamGalleryItem }) {
  const [flipped, setFlipped] = useState(false);
  return (
    <button
      type="button"
      className={`flashcard${flipped ? " is-flipped" : ""}`}
      onClick={() => setFlipped((f) => !f)}
      aria-label={`${item.title} — tap to ${flipped ? "hide" : "reveal"} the answer`}
    >
      <div className="flashcard__inner">
        <div className="flashcard__face flashcard__front">
          <span className="chip">{item.icon} What is this?</span>
          <p className="flashcard__example">&ldquo;{item.example}&rdquo;</p>
          <span className="flashcard__hint">Tap to reveal →</span>
        </div>
        <div className="flashcard__face flashcard__back">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
            <strong>{item.title}</strong>
            <RiskBadge tier={item.tier} size="sm" />
          </div>
          <ul className="flashcard__flags">
            {item.red_flags.map((f) => <li key={f}>{f}</li>)}
          </ul>
          <span className="flashcard__hint">← Tap to flip back</span>
        </div>
      </div>
    </button>
  );
}
