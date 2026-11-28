"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronsLeft, ChevronsUpDown, LogOut, X } from "lucide-react";
import { GROUPS, NAV, navFor } from "./nav-config";
import { useShell } from "./shell-context";

function toggleRail() {
  const el = document.documentElement;
  const on = el.getAttribute("data-rail") === "1";
  if (on) el.removeAttribute("data-rail");
  else el.setAttribute("data-rail", "1");
  try {
    localStorage.setItem("wm-rail", on ? "0" : "1");
  } catch {}
}

export function Sidebar({ reviewCount, matchCount, user }: { reviewCount: number; matchCount: number; user: { username: string; role: string } }) {
  const signOut = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    // Full reload on purpose: it drops every piece of panel data held in the browser.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/login");
  };
  const pathname = usePathname();
  const { drawerOpen, setDrawerOpen } = useShell();
  const current = navFor(pathname).href;
  const badge = (href: string) => (href === "/review" ? reviewCount : href === "/matches" ? matchCount : 0);

  const item = (n: (typeof NAV)[number]) => {
    const active = n.href === current;
    const count = badge(n.href);
    const Icon = n.icon;
    return (
      <li key={n.href}>
        <Link
          href={n.href}
          title={n.label}
          aria-current={active ? "page" : undefined}
          className={`sb-item group relative flex h-8 items-center gap-2.5 rounded-ctl px-2.5 text-[0.8125rem] transition-colors duration-150 ${
            active ? "bg-hover font-medium text-ink" : "text-muted hover:bg-hover hover:text-ink"
          }`}
        >
          {active && (
            <span
              className="absolute -left-3 top-1.5 bottom-1.5 w-[3px] rounded-r-full"
              style={{ background: "var(--nav-bar)" }}
            />
          )}
          <Icon size={16} strokeWidth={1.75} className="shrink-0" />
          <span className="sb-label flex-1 truncate">{n.label}</span>
          {count > 0 && (
            <>
              <span className="sb-label sb-badge-full num rounded-full bg-accent px-1.5 text-[0.6875rem] font-medium leading-[1.125rem] text-accent-ink">
                {count}
              </span>
              <span className="sb-badge-dot absolute right-2 top-1.5 hidden h-[7px] w-[7px] rounded-full bg-accent ring-2 ring-page" />
            </>
          )}
        </Link>
      </li>
    );
  };

  return (
    <aside
      data-open={drawerOpen ? "1" : "0"}
      className="sidebar fixed inset-y-0 left-0 z-40 flex flex-col border-r border-line bg-page"
    >
      <div className="sb-head flex h-14 shrink-0 items-center justify-between gap-2 px-4">
        <Link href="/" className="flex min-w-0 items-center gap-2.5">
          <Image src="/brand/adsidol-mark-black.png" alt="Adsidol" width={24} height={21} className="h-[1.3125rem] w-auto shrink-0" priority />
          <span className="sb-label min-w-0 leading-tight">
            <span className="block truncate text-[0.8438rem] font-semibold tracking-tight">Wishlist Manager</span>
            <span className="block text-[0.6875rem] text-muted">by Adsidol</span>
          </span>
        </Link>
        <button
          onClick={() => setDrawerOpen(false)}
          aria-label="Close menu"
          className="rounded-ctl p-1 text-muted hover:bg-hover lg:hidden"
        >
          <X size={16} />
        </button>
      </div>

      <nav className="scroll-thin flex-1 overflow-y-auto px-3 pb-3 pt-2">
        {GROUPS.map((g, i) => (
          <div key={g.id} className={i ? "mt-4 border-t border-line pt-3" : ""}>
            <p className="sb-label label-caps mb-1.5 px-2.5">{g.label}</p>
            <ul className="space-y-0.5">{NAV.filter((n) => n.group === g.id).map(item)}</ul>
          </div>
        ))}
      </nav>

      <div className="shrink-0 space-y-1 border-t border-line p-3">
        <button className="sb-item flex h-9 w-full items-center gap-2.5 rounded-ctl px-2 text-left hover:bg-hover">
          <span className="relative h-5 w-5 shrink-0 overflow-hidden rounded-[5px] bg-ink">
            <Image src="/brand/adsidol-mark-white.png" alt="" fill sizes="20px" className="object-contain p-[3px]" />
          </span>
          <span className="sb-label min-w-0 flex-1 truncate text-[0.8125rem] font-medium">Adsidol</span>
          <ChevronsUpDown size={14} className="sb-label text-muted" />
        </button>
        <div className="sb-item flex h-9 items-center gap-2.5 rounded-ctl px-2">
          <span className="h-5 w-5 shrink-0 rounded-full bg-gradient-to-br from-line-strong to-muted" aria-hidden />
          <span className="sb-label min-w-0 flex-1 leading-tight">
            <span className="block truncate text-[0.7812rem]">{user.username}</span>
            <span className="block truncate text-[0.6875rem] capitalize text-muted">{user.role}</span>
          </span>
          <button onClick={signOut} aria-label="Sign out" title="Sign out" className="sb-label rounded-ctl p-1.5 text-muted hover:bg-hover hover:text-ink">
            <LogOut size={14} />
          </button>
        </div>
        <button
          onClick={toggleRail}
          aria-label="Collapse sidebar"
          className="sb-rail-toggle sb-item hidden h-8 w-full items-center gap-2.5 rounded-ctl px-2.5 text-[0.75rem] text-muted hover:bg-hover hover:text-ink lg:flex"
        >
          <ChevronsLeft size={15} className="sb-collapse-icon shrink-0 transition-transform duration-200" />
          <span className="sb-label">Collapse</span>
        </button>
      </div>
    </aside>
  );
}
