import type { ReactNode } from "react";
import { Logo } from "@/components/Logo";

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-paper">
      <header className="mx-auto max-w-3xl px-6 py-5">
        <Logo />
      </header>
      <main className="mx-auto max-w-3xl px-6 pb-16">
        <h1 className="font-display text-3xl font-bold">{title}</h1>
        <div className="mt-6 space-y-4 rounded-2xl border border-line bg-white p-7 text-sm leading-relaxed text-ink-2 [&_h2]:mt-4 [&_h2]:font-semibold [&_h2]:text-ink">
          {children}
        </div>
      </main>
    </div>
  );
}
