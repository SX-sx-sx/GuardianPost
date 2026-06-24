"use client";

import { useMemo, useState } from "react";
import type { Game } from "@/lib/api";

export function AcademyGame({ game, onDone }: { game: Game; onDone?: () => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  const [selectedFlags, setSelectedFlags] = useState<Set<string>>(new Set());
  const [matched, setMatched] = useState<Set<string>>(new Set());
  const [revealed, setRevealed] = useState(false);
  const [activeLeft, setActiveLeft] = useState<string | null>(null);

  const shuffledRights = useMemo(
    () => [...(game.pairs ?? []).map((p) => p.right)].sort(() => Math.random() - 0.5),
    // stable per game instance — intentionally omits pairs from deps
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [game.id],
  );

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
          <button type="button" className="btn btn-primary" style={{ marginTop: "0.75rem" }} onClick={onDone}>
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
          <button type="button" className="btn btn-primary" onClick={() => setRevealed(true)}>
            Check ({selectedFlags.size}/{flags.length} selected)
          </button>
        ) : (
          <p className={`academy-game__feedback ${allCorrect ? "is-correct" : "is-wrong"}`}>
            {allCorrect ? "✓ You found them all!" : "✗ Tap all the red-flag phrases above."} {game.explanation}
          </p>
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
        {done && <p className="academy-game__feedback is-correct">✓ Nice! {game.explanation}</p>}
      </div>
    );
  }

  return null;
}
