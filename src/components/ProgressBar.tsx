export default function ProgressBar({ percent, reached }: { percent: number; reached?: boolean }) {
  return (
    <div
      className="h-2 w-full overflow-hidden rounded-full bg-white/60 shadow-[inset_0_1px_3px_rgba(29,29,31,0.08)]"
      role="progressbar"
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={`h-full rounded-full ${reached ? "bg-[#34C759]" : "gradient-progress"}`}
        style={{ width: `${Math.max(percent, 2)}%` }}
      />
    </div>
  );
}
