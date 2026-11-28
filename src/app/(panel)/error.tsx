"use client";

/** Shown when a page cannot load its data, for instance when the database is paused or unreachable. */
export default function PanelError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto mt-16 max-w-[34rem] rounded-card border border-line bg-surface px-6 py-8 text-center">
      <p className="text-[1rem] font-semibold">The data could not be loaded</p>
      <p className="mt-2 text-[0.875rem] text-muted">
        The database is not answering right now. Nothing has been lost: your data is stored safely. This usually clears by itself, or when the
        database plan is topped up. Try again in a moment.
      </p>
      <button onClick={reset} className="mt-5 h-9 rounded-ctl bg-primary px-4 text-[0.8125rem] font-medium text-primary-fg hover:opacity-90">
        Try again
      </button>
    </div>
  );
}
