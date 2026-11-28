"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { ChevronRight, Menu, Plus, Search } from "lucide-react";
import { GROUPS, navFor } from "./nav-config";
import { useShell } from "./shell-context";
import { AccentPicker } from "./accent-picker";

export function TopBar() {
  const pathname = usePathname();
  const router = useRouter();
  const { setDrawerOpen, setUploadOpen } = useShell();
  const search = useRef<HTMLInputElement>(null);
  const current = navFor(pathname);
  const group = GROUPS.find((g) => g.id === current.group)!;
  const advertiserSide = current.group !== "publishers";
  const searchPath = pathname.startsWith("/compare") ? "/compare" : current.group === "match" ? "/matches" : current.group === "advertisers" ? "/advertisers" : "/offers";

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-page/85 px-4 backdrop-blur-md sm:px-6">
      <button
        onClick={() => setDrawerOpen(true)}
        aria-label="Open menu"
        className="-ml-1 rounded-ctl p-1.5 text-muted hover:bg-hover lg:hidden"
      >
        <Menu size={18} />
      </button>
      <div className="flex min-w-0 items-center gap-2">
        <nav aria-label="Breadcrumb" className="hidden items-center gap-1.5 text-[0.8125rem] text-muted sm:flex">
          <Link href="/" className="hover:text-ink">Adsidol</Link>
          <ChevronRight size={13} />
          <span>{group.label}</span>
          <ChevronRight size={13} />
        </nav>
        <h1 className="truncate text-[0.9375rem] font-semibold tracking-tight">{current.label}</h1>
      </div>

      <div className="mx-auto hidden w-full max-w-[26.25rem] md:block">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            const q = search.current?.value.trim() ?? "";
            // On the page being searched, the filters already chosen stay; the search adds to them.
            const next = new URLSearchParams(pathname === searchPath ? window.location.search : "");
            if (q) next.set("q", q);
            else next.delete("q");
            const qs = next.toString();
            router.push(qs ? `${searchPath}?${qs}` : searchPath);
          }}
          className="relative block"
        >
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            ref={search}
            name="q"
            aria-label="Search offers"
            placeholder={current.group === "publishers" ? "Search apps, publishers, geos" : "Search offers, advertisers, apps"}
            className="h-9 w-full rounded-ctl border border-line-strong bg-surface pl-8 pr-14 text-[0.8125rem] outline-none transition-colors placeholder:text-muted hover:border-ink/40 focus:border-ink"
          />
          <kbd className="num pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded-[4px] border border-line bg-subtle px-1.5 py-px text-[0.6875rem] text-muted">
            ⌘K
          </kbd>
        </form>
      </div>

      <div className="ml-auto flex items-center gap-2 md:ml-0">
        <AccentPicker />
        <button
          onClick={() => setUploadOpen(advertiserSide ? "offers" : "wishlist")}
          className="inline-flex h-9 items-center gap-1.5 rounded-ctl bg-primary px-3.5 shadow-[0_1px_2px_rgb(12_10_9/0.3)] text-[0.8125rem] font-medium text-primary-fg transition-opacity hover:opacity-90"
        >
          <Plus size={14} strokeWidth={2.25} />
          {advertiserSide ? "Upload offer list" : "New upload"}
        </button>
      </div>
    </header>
  );
}
