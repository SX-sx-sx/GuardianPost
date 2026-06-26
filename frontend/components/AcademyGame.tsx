"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { recordGameComplete } from "@/lib/api";
import type { Game, TriageMessage } from "@/lib/api";

type GameResult = { score?: number; accuracy?: number };

export function AcademyGame({ game, onDone }: { game: Game; onDone?: (result?: GameResult) => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  const [selectedFlags, setSelectedFlags] = useState<Set<string>>(new Set());
  const [matched, setMatched] = useState<Set<string>>(new Set());
  const [revealed, setRevealed] = useState(false);
  const [activeLeft, setActiveLeft] = useState<string | null>(null);
  const recordedRef = useRef(false);

  // Record a completion at most once per game instance.
  const record = (result?: GameResult) => {
    if (recordedRef.current) return;
    recordedRef.current = true;
    recordGameComplete(game.id, game.title, game.type, result).catch(() => {});
  };

  const shuffledRights = useMemo(
    () => [...(game.pairs ?? []).map((p) => p.right)].sort(() => Math.random() - 0.5),
    // stable per game instance — intentionally omits pairs from deps
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [game.id],
  );

  // match_pairs records when every pair is solved
  const matchDone = game.type === "match_pairs" && matched.size === (game.pairs?.length ?? 0) && matched.size > 0;
  useEffect(() => {
    if (matchDone) record();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchDone]);

  if (game.type === "inbox_triage") {
    return <TriageGame game={game} onDone={onDone} />;
  }

  if (game.type === "scenario_quiz") {
    const correct = game.correct ?? 0;
    return (
      <div className="academy-game glass glass-strong">
        <div className="eyebrow">{game.icon} Scenario game · {game.source === "ai" ? "AI fresh" : game.source === "template" ? "Dynamic" : "Classic"}</div>
        <h3 style={{ margin: "0.5rem 0" }}>{game.title}</h3>
        <p className="academy-game__scenario">&ldquo;{game.scenario}&rdquo;</p>
        <div className="academy-game__options">
          {(game.options || []).map((opt, i) => {
            const isPicked = picked === i;
            return (
              <button
                key={i}
                type="button"
                disabled={revealed}
                className={`btn btn-block ${revealed && i === correct ? "btn-safe" : revealed && isPicked && i !== correct ? "btn-danger" : "btn-secondary"}`}
                onClick={() => {
                  setPicked(i);
                  setRevealed(true);
                  record();
                }}
              >
                {opt}
              </button>
            );
          })}
        </div>
        {revealed && (
          <p className={`academy-game__feedback ${picked === correct ? "is-correct" : "is-wrong"}`}>
            {picked === correct ? "✓ Correct!" : "✗ Not quite."} {game.explanation}
          </p>
        )}
        {revealed && onDone && (
          <button type="button" className="btn btn-primary" style={{ marginTop: "0.75rem" }} onClick={() => onDone()}>
            Play another
          </button>
        )}
      </div>
    );
  }

  if (game.type === "red_flag_hunt") {
    const flags = game.flags || [];
    const toggle = (flag: string) => {
      if (revealed) return;
      setSelectedFlags((prev) => {
        const next = new Set(prev);
        if (next.has(flag)) next.delete(flag);
        else next.add(flag);
        return next;
      });
    };
    const allCorrect =
      revealed &&
      flags.every((f) => selectedFlags.has(f)) &&
      [...selectedFlags].every((f) => flags.includes(f));

    return (
      <div className="academy-game glass glass-strong">
        <div className="eyebrow">{game.icon} Red flag hunt</div>
        <h3 style={{ margin: "0.5rem 0" }}>{game.title}</h3>
        <p style={{ color: "var(--text-muted)" }}>{game.prompt}</p>
        <p className="academy-game__scenario">{game.content}</p>
        <div className="chip-row" style={{ margin: "0.75rem 0" }}>
          {flags.map((f) => (
            <button
              key={f}
              type="button"
              className={`chip flag-chip${selectedFlags.has(f) ? " is-active" : ""}${revealed ? (flags.includes(f) ? " is-correct" : "") : ""}`}
              onClick={() => toggle(f)}
            >
              {f}
            </button>
          ))}
        </div>
        {!revealed ? (
          <button type="button" className="btn btn-primary" onClick={() => { setRevealed(true); record(); }}>
            Check ({selectedFlags.size}/{flags.length} selected)
          </button>
        ) : (
          <>
            <p className={`academy-game__feedback ${allCorrect ? "is-correct" : "is-wrong"}`}>
              {allCorrect ? "✓ You found them all!" : "✗ Tap all the red-flag phrases above."} {game.explanation}
            </p>
            {onDone && (
              <button type="button" className="btn btn-primary" style={{ marginTop: "0.75rem" }} onClick={() => onDone()}>
                Play another
              </button>
            )}
          </>
        )}
      </div>
    );
  }

  if (game.type === "match_pairs") {
    const pairs = game.pairs || [];
    const lefts = pairs.map((p) => p.left);

    const pickRight = (right: string) => {
      if (!activeLeft) return;
      const pair = pairs.find((p) => p.left === activeLeft);
      if (pair?.right === right) {
        setMatched((m) => new Set(m).add(activeLeft));
      }
      setActiveLeft(null);
    };

    const done = matched.size === pairs.length;

    return (
      <div className="academy-game glass glass-strong">
        <div className="eyebrow">{game.icon} Match pairs</div>
        <h3 style={{ margin: "0.5rem 0" }}>{game.title}</h3>
        <div className="match-grid">
          <div>
            {lefts.map((l) => (
              <button
                key={l}
                type="button"
                className={`match-item${activeLeft === l ? " is-active" : ""}${matched.has(l) ? " is-done" : ""}`}
                disabled={matched.has(l)}
                onClick={() => setActiveLeft(l)}
              >
                {l}
              </button>
            ))}
          </div>
          <div>
            {shuffledRights.map((r) => (
              <button key={r} type="button" className="match-item" onClick={() => pickRight(r)}>
                {r}
              </button>
            ))}
          </div>
        </div>
        {done && (
          <>
            <p className="academy-game__feedback is-correct">✓ Nice! {game.explanation}</p>
            {onDone && (
              <button type="button" className="btn btn-primary" style={{ marginTop: "0.75rem" }} onClick={() => onDone()}>
                Play another
              </button>
            )}
          </>
        )}
      </div>
    );
  }

  return null;
}

// ── Scam or Safe? — the flagship timed triage game ───────────────────────────

const CHANNEL_META: Record<string, { icon: string; label: string }> = {
  sms: { icon: "💬", label: "Text message" },
  email: { icon: "📧", label: "Email" },
  call: { icon: "📞", label: "Phone call" },
  dm: { icon: "🗨️", label: "Direct message" },
  mail: { icon: "✉️", label: "Letter" },
};

const SECONDS_PER_CARD = 12;
const STARTING_LIVES = 3;

type Verdict = { msg: TriageMessage; choice: "scam" | "safe" | null; correct: boolean };

function TriageGame({ game, onDone }: { game: Game; onDone?: (result?: GameResult) => void }) {
  const messages = useMemo(() => game.messages ?? [], [game.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [round, setRound] = useState(0); // bump to restart
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<"playing" | "reveal" | "over">("playing");
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [lives, setLives] = useState(STARTING_LIVES);
  const [choice, setChoice] = useState<"scam" | "safe" | null>(null);
  const [verdicts, setVerdicts] = useState<Verdict[]>([]);
  const [timeLeft, setTimeLeft] = useState(SECONDS_PER_CARD * 1000);
  const recordedRef = useRef(false);

  const total = messages.length;
  const current = messages[idx];

  // Per-card countdown — only while actively judging this card.
  useEffect(() => {
    if (phase !== "playing") return;
    if (timeLeft <= 0) {
      answer(null); // ran out of time → counts as a miss
      return;
    }
    const t = setTimeout(() => setTimeLeft((ms) => ms - 100), 100);
    return () => clearTimeout(t);
  }, [phase, timeLeft]); // eslint-disable-line react-hooks/exhaustive-deps

  function answer(pick: "scam" | "safe" | null) {
    if (phase !== "playing" || !current) return;
    const correct = pick !== null && pick === current.label;
    if (correct) {
      const timeBonus = Math.max(0, Math.round(timeLeft / 1000)) * 10;
      const streakBonus = streak * 25;
      setScore((s) => s + 100 + timeBonus + streakBonus);
      setStreak((st) => {
        const next = st + 1;
        setBestStreak((b) => Math.max(b, next));
        return next;
      });
    } else {
      setStreak(0);
      setLives((l) => l - 1);
    }
    setChoice(pick);
    setVerdicts((v) => [...v, { msg: current, choice: pick, correct }]);
    setPhase("reveal");
  }

  function next() {
    const outOfLives = lives <= 0;
    const lastCard = idx + 1 >= total;
    if (outOfLives || lastCard) {
      setPhase("over");
      return;
    }
    setIdx((i) => i + 1);
    setChoice(null);
    setTimeLeft(SECONDS_PER_CARD * 1000);
    setPhase("playing");
  }

  function restart() {
    recordedRef.current = false;
    setRound((r) => r + 1);
    setIdx(0);
    setPhase("playing");
    setScore(0);
    setStreak(0);
    setBestStreak(0);
    setLives(STARTING_LIVES);
    setChoice(null);
    setVerdicts([]);
    setTimeLeft(SECONDS_PER_CARD * 1000);
  }

  const correctCount = verdicts.filter((v) => v.correct).length;
  const accuracy = verdicts.length ? Math.round((correctCount / verdicts.length) * 100) : 0;

  // Record the result once when the round ends.
  useEffect(() => {
    if (phase === "over" && !recordedRef.current) {
      recordedRef.current = true;
      recordGameComplete(game.id, game.title, game.type, { score, accuracy }).catch(() => {});
    }
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!total) return null;

  if (phase === "over") {
    const misses = verdicts.filter((v) => !v.correct);
    const grade = accuracy >= 90 ? "Scam-proof! 🛡️" : accuracy >= 70 ? "Sharp eye 👀" : accuracy >= 50 ? "Getting there 💪" : "Keep training 📚";
    return (
      <div className="academy-game glass glass-strong" key={round}>
        <div className="eyebrow">{game.icon} Scam or Safe? · Results</div>
        <h3 style={{ margin: "0.4rem 0 0.2rem" }}>{grade}</h3>
        <div className="triage-scoreboard">
          <div className="triage-stat"><span className="triage-stat__num">{score.toLocaleString()}</span><span className="triage-stat__label">Score</span></div>
          <div className="triage-stat"><span className="triage-stat__num">{correctCount}/{verdicts.length}</span><span className="triage-stat__label">Correct</span></div>
          <div className="triage-stat"><span className="triage-stat__num">{accuracy}%</span><span className="triage-stat__label">Accuracy</span></div>
          <div className="triage-stat"><span className="triage-stat__num">🔥{bestStreak}</span><span className="triage-stat__label">Best streak</span></div>
        </div>
        {misses.length > 0 && (
          <div className="triage-review">
            <p style={{ fontWeight: 700, margin: "0.5rem 0" }}>Worth a second look:</p>
            {misses.map((m, i) => (
              <div key={i} className="triage-review__item card">
                <div className="triage-review__head">
                  <span className={`chip ${m.msg.label === "scam" ? "chip-scam" : "chip-safe"}`}>
                    Actually {m.msg.label === "scam" ? "a SCAM" : "SAFE"}
                  </span>
                  <span style={{ color: "var(--text-muted)", fontSize: "0.8rem" }}>
                    {CHANNEL_META[m.msg.channel]?.icon} {m.msg.sender}
                  </span>
                </div>
                <p className="triage-review__text">&ldquo;{m.msg.text}&rdquo;</p>
                <p className="triage-review__why">{m.msg.why}</p>
                {m.msg.red_flags.length > 0 && (
                  <div className="chip-row" style={{ marginTop: "0.4rem" }}>
                    {m.msg.red_flags.map((f) => <span key={f} className="chip flag-chip is-correct">{f}</span>)}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginTop: "1rem" }}>
          <button type="button" className="btn btn-primary" onClick={restart}>🔁 Play again</button>
          {onDone && <button type="button" className="btn btn-secondary" onClick={() => onDone({ score, accuracy })}>Back to games</button>}
        </div>
      </div>
    );
  }

  const ch = CHANNEL_META[current.channel] ?? { icon: "📩", label: "Message" };
  const timePct = Math.max(0, (timeLeft / (SECONDS_PER_CARD * 1000)) * 100);
  const lowTime = timeLeft <= 4000;

  return (
    <div className="academy-game glass glass-strong" key={round}>
      <div className="triage-hud">
        <span className="eyebrow">{game.icon} Scam or Safe?</span>
        <div className="triage-hud__stats">
          <span className="triage-hud__hearts" aria-label={`${lives} lives left`}>
            {Array.from({ length: STARTING_LIVES }).map((_, i) => (
              <span key={i} style={{ opacity: i < lives ? 1 : 0.2 }}>❤️</span>
            ))}
          </span>
          <span className="triage-hud__chip">Score {score.toLocaleString()}</span>
          {streak >= 2 && <span className="triage-hud__chip triage-hud__streak">🔥 x{streak}</span>}
        </div>
      </div>

      <div className="triage-progress">Message {idx + 1} / {total}</div>
      <div className={`triage-timer ${lowTime ? "is-low" : ""}`}>
        <div className="triage-timer__bar" style={{ width: `${timePct}%` }} />
      </div>

      <div className="triage-card">
        <div className="triage-card__from">
          <span className="triage-card__channel">{ch.icon} {ch.label}</span>
          <span className="triage-card__sender">From: {current.sender}</span>
        </div>
        <p className="triage-card__text">{current.text}</p>
      </div>

      {phase === "playing" ? (
        <div className="triage-actions">
          <button type="button" className="btn btn-danger btn-block" onClick={() => answer("scam")}>🚫 Scam</button>
          <button type="button" className="btn btn-safe btn-block" onClick={() => answer("safe")}>✅ Safe</button>
        </div>
      ) : (
        <div className="triage-reveal">
          <p className={`academy-game__feedback ${verdicts[verdicts.length - 1]?.correct ? "is-correct" : "is-wrong"}`}>
            {verdicts[verdicts.length - 1]?.correct
              ? "✓ Correct!"
              : choice === null
                ? `⏱ Out of time — it was ${current.label.toUpperCase()}.`
                : `✗ Not quite — it was ${current.label.toUpperCase()}.`}{" "}
            {current.why}
          </p>
          {current.red_flags.length > 0 && (
            <div className="chip-row" style={{ margin: "0.3rem 0 0.6rem" }}>
              {current.red_flags.map((f) => <span key={f} className="chip flag-chip is-correct">{f}</span>)}
            </div>
          )}
          <button type="button" className="btn btn-primary btn-block" onClick={next}>
            {lives <= 0 ? "See results" : idx + 1 >= total ? "Finish" : "Next →"}
          </button>
        </div>
      )}
    </div>
  );
}
