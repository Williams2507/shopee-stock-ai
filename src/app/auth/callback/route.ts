import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Link de confirmação de e-mail / recuperação de senha do Supabase. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next") || "/painel";
  if (code) {
    const supabase = createClient();
    await supabase.auth.exchangeCodeForSession(code);
  }
  return NextResponse.redirect(new URL(next.startsWith("/") ? next : "/painel", url.origin));
}
