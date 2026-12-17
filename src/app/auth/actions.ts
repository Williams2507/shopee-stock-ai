"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type AuthState = { error?: string; message?: string };

const appUrl = () => process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

function translate(msg: string) {
  if (/invalid login/i.test(msg)) return "E-mail ou senha incorretos.";
  if (/already registered/i.test(msg)) return "Este e-mail já tem conta. Entre ou recupere a senha.";
  if (/email not confirmed/i.test(msg)) return "Confirme seu e-mail pelo link que enviamos.";
  if (/password/i.test(msg) && /6/.test(msg)) return "A senha precisa ter pelo menos 6 caracteres.";
  return msg;
}

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  const supabase = createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(form.get("email") || "").trim(),
    password: String(form.get("password") || ""),
  });
  if (error) return { error: translate(error.message) };
  const next = String(form.get("next") || "/painel");
  redirect(next.startsWith("/painel") ? next : "/painel");
}

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  const supabase = createClient();
  const password = String(form.get("password") || "");
  if (password.length < 8) return { error: "Use uma senha com pelo menos 8 caracteres." };
  const { data, error } = await supabase.auth.signUp({
    email: String(form.get("email") || "").trim(),
    password,
    options: {
      data: { full_name: String(form.get("name") || "").trim() },
      emailRedirectTo: `${appUrl()}/auth/callback?next=/painel/conexao`,
    },
  });
  if (error) return { error: translate(error.message) };
  if (!data.session) return { message: "Conta criada! Enviamos um link de confirmação para o seu e-mail." };
  redirect("/painel/conexao");
}

export async function requestReset(_: AuthState, form: FormData): Promise<AuthState> {
  const supabase = createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(String(form.get("email") || "").trim(), {
    redirectTo: `${appUrl()}/auth/callback?next=/nova-senha`,
  });
  if (error) return { error: translate(error.message) };
  return { message: "Se o e-mail tiver conta, você vai receber um link para criar uma nova senha." };
}

export async function updatePassword(_: AuthState, form: FormData): Promise<AuthState> {
  const password = String(form.get("password") || "");
  if (password.length < 8) return { error: "Use uma senha com pelo menos 8 caracteres." };
  const supabase = createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: translate(error.message) };
  redirect("/painel");
}

export async function signOut() {
  const supabase = createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
