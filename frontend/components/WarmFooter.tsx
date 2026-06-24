export function WarmFooter() {
  return (
    <footer className="warm-footer">
      <div style={{ display: "flex", gap: "1rem", justifyContent: "center", flexWrap: "wrap", marginBottom: "0.5rem", fontSize: "0.85rem" }}>
        <a href="#" style={{ color: "var(--muted)" }}>Privacy Policy</a>
        <a href="#" style={{ color: "var(--muted)" }}>Terms of Service</a>
        <a href="mailto:support@guardianpost.app" style={{ color: "var(--muted)" }}>Support</a>
      </div>
      Developed for <strong>AI in Action</strong>
    </footer>
  );
}
