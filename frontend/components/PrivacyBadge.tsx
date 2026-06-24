export function PrivacyBadge({ explanationSource }: { explanationSource?: string }) {
  return (
    <div className="privacy-badge" aria-label="Privacy protections">
      <span>🔒 PII redacted</span>
      <span>⚖️ Rules-based verdict</span>
      <span>{explanationSource === "llm" ? "🤖 Explanation by AI · data minimised" : "🏠 Processed privately"}</span>
    </div>
  );
}
