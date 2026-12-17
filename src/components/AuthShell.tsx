import type { ReactNode } from "react";
import { Logo } from "@/components/Logo";

export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-paper px-4 py-10">
      <Logo />
      <div className="mt-6 w-full max-w-sm rounded-2xl border border-line bg-white p-7">
        <h1 className="font-display text-2xl font-bold">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-ink-3">{subtitle}</p> : null}
        <div className="mt-6">{children}</div>
      </div>
      {footer ? <div className="mt-5 text-sm text-ink-3">{footer}</div> : null}
    </div>
  );
}

export function Field({ label, ...props }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-ink-3">{label}</span>
      <input {...props} className="input mt-1 w-full py-2.5 text-sm" />
    </label>
  );
}

export function FormMessage({ error, message }: { error?: string; message?: string }) {
  if (error) return <p className="rounded-lg bg-brand-soft px-3 py-2 text-[13px] text-brand-deep">{error}</p>;
  if (message) return <p className="rounded-lg bg-ok-bg px-3 py-2 text-[13px] text-ok-dark">{message}</p>;
  return null;
}
