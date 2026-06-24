"use client";

export function ActionCards({ steps }: { steps: string[] }) {
  if (!steps.length) return null;
  return (
    <div className="action-cards">
      <h3 className="action-cards__title">What to do now</h3>
      <ol className="action-cards__list">
        {steps.map((step, i) => (
          <li key={i} className="action-cards__item glass glass-strong">
            <span className="action-cards__num">{i + 1}</span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
