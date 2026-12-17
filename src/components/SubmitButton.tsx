"use client";
import { useFormStatus } from "react-dom";

export function SubmitButton({ children, className = "btn-dark w-full py-2.5 text-sm" }: { children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={className}>
      {pending ? "Aguarde…" : children}
    </button>
  );
}
