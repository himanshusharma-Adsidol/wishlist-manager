import type { ReactNode } from "react";

export function Card({
  title,
  subtitle,
  action,
  children,
  className = "",
  bodyClass = "",
  delay = 0,
}: {
  title?: string;
  subtitle?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClass?: string;
  delay?: number;
}) {
  return (
    <section
      className={`rise rounded-card border border-line bg-surface ${className}`}
      style={{ animationDelay: `${delay}ms` }}
    >
      {title && (
        <header className="flex items-start justify-between gap-4 px-5 pt-4">
          <div className="min-w-0">
            <h2 className="text-[0.8125rem] font-semibold tracking-tight text-ink">{title}</h2>
            {subtitle && <p className="mt-0.5 text-[0.75rem] text-muted">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      <div className={`px-5 pb-5 ${title ? "pt-4" : "pt-5"} ${bodyClass}`}>{children}</div>
    </section>
  );
}
