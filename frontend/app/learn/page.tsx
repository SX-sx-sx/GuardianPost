"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthenticatedLayout } from "@/components/AuthenticatedLayout";
import { AcademyGame } from "@/components/AcademyGame";
import { RiskBadge } from "@/components/RiskBadge";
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
  recordGameComplete,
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

type Tab = "courses" | "lessons" | "games" | "gallery" | "quiz";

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

  const load = useCallback(async (signal?: AbortSignal) => {
    const band = ageBand === "all" ? undefined : ageBand;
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
      setTab("quiz");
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
        {(["courses", "lessons", "games", "gallery", "quiz"] as Tab[]).map((t) => (
          <button key={t} type="button" className={`btn ${tab === t ? "btn-primary" : "btn-secondary"}`} onClick={() => setTab(t)}>
            {t === "courses" && "📚 Courses"}
            {t === "lessons" && "📖 Lessons"}
            {t === "games" && "🎮 Games"}
            {t === "gallery" && "🖼️ Gallery"}
            {t === "quiz" && "❓ Quiz"}
          </button>
        ))}
      </div>

      {!user && (
        <p className="card" style={{ padding: "0.75rem 1rem", marginBottom: "1rem", fontSize: "0.92rem" }}>
          Browsing is open to everyone. <button type="button" className="btn btn-primary" style={{ marginLeft: "0.5rem" }} onClick={() => router.push("/")}>Sign in</button> to save progress and generate AI content.
        </p>
      )}

      {tab === "courses" && !activeCourse && (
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

          {activeGame ? (
            <div style={{ display: "grid", gap: "0.75rem" }}>
              <button type="button" className="btn btn-secondary" style={{ justifySelf: "start" }} onClick={() => setActiveGame(null)}>
                ← Back to games
              </button>
              <AcademyGame game={activeGame} onDone={() => {
                recordGameComplete(activeGame.id, activeGame.title, activeGame.type).catch(() => {});
                setActiveGame(null);
              }} />
            </div>
          ) : (
            <div className="academy-grid">
              {games.map((g) => (
                <button key={g.id} type="button" className="academy-card card" onClick={() => setActiveGame(g)}>
                  <span style={{ fontSize: "1.8rem" }}>{g.icon}</span>
                  <strong>{g.title}</strong>
                  <span className="chip">{g.type.replace(/_/g, " ")}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "gallery" && (
        <div style={{ display: "grid", gap: "0.85rem" }}>
          {gallery.map((g) => (
            <div key={g.id} className="card" style={{ padding: "1.1rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
                <strong>{g.icon} {g.title}</strong>
                <RiskBadge tier={g.tier} size="sm" />
              </div>
              <p style={{ fontStyle: "italic", margin: "0.6rem 0", fontSize: "0.95rem" }}>&ldquo;{g.example}&rdquo;</p>
              <ul style={{ margin: 0, paddingLeft: "1.1rem", color: "var(--text-muted)", fontSize: "0.9rem" }}>
                {g.red_flags.map((f) => <li key={f}>{f}</li>)}
              </ul>
            </div>
          ))}
        </div>
      )}

      {tab === "quiz" && (
        <div style={{ display: "grid", gap: "1rem" }}>
          {user && (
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
      )}
    </AuthenticatedLayout>
  );
}

function LessonView({ lesson, onClose, badge }: { lesson: Lesson; onClose: () => void; badge?: string }) {
  return (
    <div className="card" style={{ padding: "1.25rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem", flexWrap: "wrap" }}>
        <div>
          {badge && <span className="chip" style={{ marginBottom: "0.35rem" }}>{badge}</span>}
          <h2 className="font-display" style={{ margin: "0.25rem 0" }}>{lesson.title}</h2>
          <span style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>{lesson.duration_min} min read</span>
        </div>
        <button type="button" className="btn btn-secondary" onClick={onClose}>Back</button>
      </div>
      {lesson.sections.map((s, i) => (
        <div key={i} style={{ marginTop: "1rem" }}>
          <div style={{ fontWeight: 750, color: "var(--brand-deep)" }}>{s.heading}</div>
          <p style={{ margin: "0.35rem 0 0" }}>{s.body}</p>
        </div>
      ))}
      <div className="card" style={{ marginTop: "1rem", padding: "0.85rem", background: "var(--safe-bg)" }}>
        <strong>Remember:</strong> {lesson.key_takeaway}
      </div>
    </div>
  );
}
