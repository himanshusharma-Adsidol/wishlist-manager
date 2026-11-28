import type { ReactNode } from "react";

export function PageHead({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
      <div>
        <h2 className="text-[1.25rem] font-semibold tracking-tight">{title}</h2>
        {children && <p className="mt-0.5 text-[0.8125rem] text-muted">{children}</p>}
      </div>
      {action}
    </div>
  );
}
