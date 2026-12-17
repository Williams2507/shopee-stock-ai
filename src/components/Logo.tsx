import Link from "next/link";
import { APP_NAME } from "@/lib/brand";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5 no-underline">
      <span className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-brand">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" aria-hidden="true">
          <path d="M4 17l5-5 4 4 7-8" />
        </svg>
      </span>
      <span className="font-display text-[17px] font-bold text-ink">{APP_NAME}</span>
    </Link>
  );
}
