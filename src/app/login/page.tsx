import Image from "next/image";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login/login-form";
import { LoginVisual } from "@/components/login/login-visual";
import { getUser } from "@/lib/server/auth";
import { safeNext } from "@/lib/session-cookie";

export const metadata = { title: "Sign in · Wishlist Manager" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : null);
  if (await getUser()) redirect(next);
  return (
    <main className="grid min-h-screen bg-page lg:grid-cols-[minmax(26rem,0.82fr)_1fr]">
      <section className="flex min-h-screen flex-col px-6 py-8 sm:px-12">
        <div className="lg-in flex items-center gap-2.5">
          <Image src="/brand/adsidol-mark-black.png" alt="Adsidol" width={28} height={24} className="h-6 w-auto" priority />
          <span className="leading-tight">
            <span className="block text-[0.9375rem] font-semibold tracking-tight">Wishlist Manager</span>
            <span className="block text-[0.6875rem] text-muted">by Adsidol</span>
          </span>
        </div>

        <div className="mx-auto flex w-full max-w-[23rem] flex-1 flex-col justify-center py-10">
          <h1 className="lg-in text-[1.75rem] font-semibold leading-tight tracking-tight" style={{ animationDelay: "60ms" }}>
            Sign in
          </h1>
          <p className="lg-in mb-8 mt-2 text-[0.9375rem] text-muted" style={{ animationDelay: "110ms" }}>
            Use the account your administrator gave you.
          </p>
          <LoginForm next={next} />
        </div>

        <p className="lg-in text-[0.75rem] leading-relaxed text-muted" style={{ animationDelay: "360ms" }}>
          Access is restricted to the Adsidol team. Sign-ins are recorded.
        </p>
      </section>
      <LoginVisual />
    </main>
  );
}
