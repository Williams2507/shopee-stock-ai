import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { buildAuthUrl } from "@/lib/shopee/client";

export const dynamic = "force-dynamic";

/** Manda o vendedor para a tela de autorização da Shopee. */
export async function GET(request: Request) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;
  if (!user) return NextResponse.redirect(`${appUrl}/login?next=/painel/conexao`);

  try {
    return NextResponse.redirect(buildAuthUrl(`${appUrl}/api/shopee/callback`));
  } catch (e) {
    return NextResponse.redirect(
      `${appUrl}/painel/conexao?erro=${encodeURIComponent((e as Error).message)}`,
    );
  }
}
