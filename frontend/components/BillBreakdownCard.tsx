"use client";

import type { BillBreakdown } from "@/lib/api";

export function BillBreakdownCard({ bill }: { bill: BillBreakdown }) {
  return (
    <div className="glass glass-strong bill-card">
      <div className="eyebrow">Bill explainer</div>
      <p style={{ margin: "0.5rem 0 1rem", fontWeight: 600 }}>{bill.summary}</p>
      {bill.line_items.length > 0 && (
        <ul className="bill-card__lines">
          {bill.line_items.map((line, i) => (
            <li key={i}>
              <div>
                <strong>{line.label}</strong>
                <span style={{ color: "var(--text-muted)", fontSize: "0.88rem" }}> — {line.note}</span>
              </div>
              <span style={{ fontWeight: 700 }}>{line.amount}</span>
            </li>
          ))}
        </ul>
      )}
      {bill.dispute_hint && (
        <p className="bill-card__hint">💡 {bill.dispute_hint}</p>
      )}
    </div>
  );
}
