export function SkeletonGrid({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="flex items-center gap-3 p-3 rounded-xl border border-border-light dark:border-border-dark bg-white dark:bg-surface-dark-elevated animate-pulse"
        >
          <div className="w-6 h-6 rounded bg-surface dark:bg-surface-dark shrink-0" />
          <div className="flex-1 space-y-1.5">
            <div className="h-3 rounded bg-surface dark:bg-surface-dark w-3/4" />
            <div className="h-2.5 rounded bg-surface dark:bg-surface-dark w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}
