"use client";
import { type ReactNode, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Sidebar } from "./sidebar";
import { TopBar } from "./topbar";
import { UploadSheet } from "./upload-sheet";
import { OfferListSheet } from "./offer-list-sheet";
import { ShellContext } from "./shell-context";

export function AppShell({
  children,
  reviewCount,
  matchCount,
  publishers,
  advertisers,
  user,
}: {
  children: ReactNode;
  reviewCount: number;
  matchCount: number;
  publishers: string[];
  advertisers: string[];
  user: { username: string; role: string };
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState<false | "wishlist" | "offers">(false);
  const pathname = usePathname();
  useEffect(() => {
    const id = requestAnimationFrame(() => setDrawerOpen(false));
    return () => cancelAnimationFrame(id);
  }, [pathname]);

  return (
    <ShellContext.Provider value={{ drawerOpen, setDrawerOpen, uploadOpen, setUploadOpen }}>
      <Sidebar reviewCount={reviewCount} matchCount={matchCount} user={user} />
      {drawerOpen && (
        <div className="fade fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setDrawerOpen(false)} />
      )}
      <div className="main-shift min-h-screen">
        <TopBar />
        <main className="mx-auto w-full max-w-[100rem] px-4 pb-16 pt-5 sm:px-6">{children}</main>
      </div>
      {uploadOpen === "wishlist" && <UploadSheet publishers={publishers} username={user.username} onClose={() => setUploadOpen(false)} />}
      {uploadOpen === "offers" && <OfferListSheet advertisers={advertisers} username={user.username} onClose={() => setUploadOpen(false)} />}
    </ShellContext.Provider>
  );
}
