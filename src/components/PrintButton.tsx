"use client";
export function PrintButton({ label = "Baixar PDF" }: { label?: string }) {
  return (
    <button type="button" className="btn-dark" onClick={() => window.print()}>
      {label}
    </button>
  );
}
