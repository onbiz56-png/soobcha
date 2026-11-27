export default function ProgressBar({ percent, reached }: { percent: number; reached?: boolean }) {
  return (
    <div
      className="h-2 w-full overflow-hidden rounded-full bg-beige"
      role="progressbar"
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={`h-full rounded-full ${reached ? "bg-olive-dark" : "bg-olive"}`}
        style={{ width: `${Math.max(percent, 2)}%` }}
      />
    </div>
  );
}
