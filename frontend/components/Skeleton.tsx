// Shimmering placeholder used while the dashboard feed loads.
export function Skeleton({
  height = 16,
  width = "100%",
  radius = 12,
}: {
  height?: number | string;
  width?: number | string;
  radius?: number;
}) {
  return <div className="shimmer" style={{ height, width, borderRadius: radius }} />;
}

export function CardSkeleton() {
  return (
    <div className="card" style={{ padding: "1.25rem", display: "grid", gap: "0.8rem" }}>
      <Skeleton height={22} width="40%" />
      <Skeleton height={16} width="90%" />
      <Skeleton height={16} width="75%" />
      <Skeleton height={48} width="100%" radius={14} />
    </div>
  );
}
