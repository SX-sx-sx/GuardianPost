// Layered aurora mesh: multiple blurred gradient orbs + sparkles + noise.
// Animations use transform/opacity only (compositor-friendly). See globals.css.
export function Background() {
  return (
    <div className="app-bg" aria-hidden>
      <div className="app-bg__mesh" />
      <div className="app-bg__aurora app-bg__aurora--a" />
      <div className="app-bg__aurora app-bg__aurora--b" />
      <div className="app-bg__blob app-bg__blob--1" />
      <div className="app-bg__blob app-bg__blob--2" />
      <div className="app-bg__blob app-bg__blob--3" />
      <div className="app-bg__blob app-bg__blob--4" />
      <div className="app-bg__beam" />
      <div className="app-bg__sparkles">
        {Array.from({ length: 14 }).map((_, i) => (
          <span key={i} className={`app-bg__spark app-bg__spark--${(i % 7) + 1}`} />
        ))}
      </div>
      <div className="app-bg__noise" />
    </div>
  );
}
