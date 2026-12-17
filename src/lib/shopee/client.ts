import "server-only";
import crypto from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Cliente da Shopee Open Platform API v2.
 * Docs: https://open.shopee.com/developer-guide
 *
 * Assinatura:
 *  - APIs públicas (auth):  HMAC-SHA256(partner_key, partner_id + path + timestamp)
 *  - APIs de loja:          HMAC-SHA256(partner_key, partner_id + path + timestamp + access_token + shop_id)
 */

const HOST = (process.env.SHOPEE_HOST || "https://openplatform.shopee.com.br").replace(/\/$/, "");

function partnerId(): number {
  const id = Number(process.env.SHOPEE_PARTNER_ID);
  if (!id) throw new Error("SHOPEE_PARTNER_ID não configurado");
  return id;
}
function partnerKey(): string {
  const k = process.env.SHOPEE_PARTNER_KEY;
  if (!k) throw new Error("SHOPEE_PARTNER_KEY não configurado");
  return k;
}

export function sign(base: string): string {
  return crypto.createHmac("sha256", partnerKey()).update(base).digest("hex");
}

const now = () => Math.floor(Date.now() / 1000);

export class ShopeeError extends Error {
  constructor(public code: string, message: string, public requestId?: string) {
    super(`${code}: ${message}`);
  }
  get isAuth() {
    return /auth|access_token|token/i.test(this.code) && !/permission/i.test(this.code);
  }
  get isPermission() {
    return /permission|not_authorized|no_auth|unauthorized/i.test(this.code + this.message);
  }
}

type Params = Record<string, string | number | boolean | Array<string | number> | undefined | null>;

function toQuery(params: Params): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    qs.set(k, Array.isArray(v) ? v.join(",") : String(v));
  }
  return qs.toString();
}

async function parse(res: Response) {
  const text = await res.text();
  let json: any;
  try {
    json = JSON.parse(text);
  } catch {
    throw new ShopeeError(`http_${res.status}`, text.slice(0, 200));
  }
  if (json.error) throw new ShopeeError(String(json.error), String(json.message || ""), json.request_id);
  if (!res.ok) throw new ShopeeError(`http_${res.status}`, text.slice(0, 200));
  return json;
}

// ---------------------------------------------------------------------
// Autorização (OAuth da loja)
// ---------------------------------------------------------------------

/** URL para o vendedor autorizar a loja. A Shopee volta com ?code=&shop_id= */
export function buildAuthUrl(redirectUrl: string): string {
  const path = "/api/v2/shop/auth_partner";
  const ts = now();
  const s = sign(`${partnerId()}${path}${ts}`);
  return `${HOST}${path}?${toQuery({ partner_id: partnerId(), timestamp: ts, sign: s, redirect: redirectUrl })}`;
}

export interface TokenPair {
  access_token: string;
  refresh_token: string;
  expire_in: number;
}

async function publicPost(path: string, body: Record<string, unknown>) {
  const ts = now();
  const s = sign(`${partnerId()}${path}${ts}`);
  const res = await fetch(`${HOST}${path}?${toQuery({ partner_id: partnerId(), timestamp: ts, sign: s })}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, partner_id: partnerId() }),
    cache: "no-store",
  });
  return parse(res);
}

export async function getTokenByCode(code: string, shopId: number): Promise<TokenPair> {
  return publicPost("/api/v2/auth/token/get", { code, shop_id: shopId });
}

export async function refreshAccessToken(refreshToken: string, shopId: number): Promise<TokenPair> {
  return publicPost("/api/v2/auth/access_token/get", { refresh_token: refreshToken, shop_id: shopId });
}

// ---------------------------------------------------------------------
// Chamadas de loja com token salvo e renovação automática
// ---------------------------------------------------------------------

export interface ShopRef {
  id: string; // uuid interno
  shopee_shop_id: number;
}

export async function saveTokens(shopUuid: string, t: TokenPair) {
  const admin = createAdminClient();
  const { error } = await admin.from("shop_tokens").upsert({
    shop_id: shopUuid,
    access_token: t.access_token,
    refresh_token: t.refresh_token,
    access_expires_at: new Date(Date.now() + (t.expire_in - 60) * 1000).toISOString(),
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

export class ShopeeShopClient {
  private token: { access_token: string; refresh_token: string; access_expires_at: string } | null = null;

  constructor(public shop: ShopRef) {}

  private async loadToken(forceRefresh = false) {
    const admin = createAdminClient();
    if (!this.token) {
      const { data, error } = await admin
        .from("shop_tokens")
        .select("access_token, refresh_token, access_expires_at")
        .eq("shop_id", this.shop.id)
        .single();
      if (error || !data) throw new ShopeeError("no_token", "Loja sem token. Reconecte a Shopee.");
      this.token = data;
    }
    const expiring = new Date(this.token.access_expires_at).getTime() - Date.now() < 5 * 60 * 1000;
    if (forceRefresh || expiring) {
      try {
        const t = await refreshAccessToken(this.token.refresh_token, this.shop.shopee_shop_id);
        await saveTokens(this.shop.id, t);
        this.token = {
          access_token: t.access_token,
          refresh_token: t.refresh_token,
          access_expires_at: new Date(Date.now() + (t.expire_in - 60) * 1000).toISOString(),
        };
      } catch (e) {
        // Outra execução pode ter renovado antes: relê do banco uma vez.
        const { data } = await admin
          .from("shop_tokens")
          .select("access_token, refresh_token, access_expires_at")
          .eq("shop_id", this.shop.id)
          .single();
        if (data && data.access_token !== this.token.access_token) {
          this.token = data;
        } else {
          await admin
            .from("shops")
            .update({ status: "expired", last_error: String((e as Error).message) })
            .eq("id", this.shop.id);
          throw e;
        }
      }
    }
    return this.token.access_token;
  }

  async call<T = any>(method: "GET" | "POST", path: string, params: Params = {}, retry = true): Promise<T> {
    const accessToken = await this.loadToken();
    const ts = now();
    const shopId = this.shop.shopee_shop_id;
    const s = sign(`${partnerId()}${path}${ts}${accessToken}${shopId}`);
    const common = { partner_id: partnerId(), timestamp: ts, access_token: accessToken, shop_id: shopId, sign: s };

    let res: Response;
    if (method === "GET") {
      res = await fetch(`${HOST}${path}?${toQuery({ ...common, ...params })}`, { cache: "no-store" });
    } else {
      res = await fetch(`${HOST}${path}?${toQuery(common)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
        cache: "no-store",
      });
    }

    try {
      return await parse(res);
    } catch (e) {
      if (e instanceof ShopeeError) {
        if (retry && e.isAuth) {
          await this.loadToken(true);
          return this.call(method, path, params, false);
        }
        // limite de requisições: espera e tenta de novo
        if (retry && /too_many|rate|frequen/i.test(e.code + e.message)) {
          await new Promise((r) => setTimeout(r, 1500));
          return this.call(method, path, params, false);
        }
      }
      throw e;
    }
  }

  /** Envio multipart (ex.: /api/v2/media_space/upload_image). */
  async upload<T = any>(path: string, form: FormData): Promise<T> {
    const accessToken = await this.loadToken();
    const ts = now();
    const shopId = this.shop.shopee_shop_id;
    const s = sign(`${partnerId()}${path}${ts}${accessToken}${shopId}`);
    const qs = toQuery({ partner_id: partnerId(), timestamp: ts, access_token: accessToken, shop_id: shopId, sign: s });
    const res = await fetch(`${HOST}${path}?${qs}`, { method: "POST", body: form, cache: "no-store" });
    try {
      return await parse(res);
    } catch (e) {
      // algumas contas tratam upload_image como API pública (sem token/loja)
      if (e instanceof ShopeeError && /sign|access_token|shop/i.test(e.code + e.message)) {
        const ts2 = now();
        const s2 = sign(`${partnerId()}${path}${ts2}`);
        const res2 = await fetch(`${HOST}${path}?${toQuery({ partner_id: partnerId(), timestamp: ts2, sign: s2 })}`, {
          method: "POST",
          body: form,
          cache: "no-store",
        });
        return parse(res2);
      }
      throw e;
    }
  }

  get<T = any>(path: string, params?: Params) {
    return this.call<T>("GET", path, params);
  }
  post<T = any>(path: string, body?: Params) {
    return this.call<T>("POST", path, body);
  }
}

// ---------------------------------------------------------------------
// Push (webhook): Authorization = HMAC-SHA256(partner_key, url + "|" + body)
// ---------------------------------------------------------------------
export function verifyPush(url: string, rawBody: string, authorization: string | null): boolean {
  if (!authorization) return false;
  const expected = sign(`${url}|${rawBody}`);
  const a = Buffer.from(expected);
  const b = Buffer.from(authorization);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Executa tarefas com limite de concorrência (a Shopee limita requisições por segundo). */
export async function pool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx]);
    }
  });
  await Promise.all(workers);
  return out;
}

export function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

/** true quando o app aponta para o ambiente de teste da Shopee. */
export function isSandbox(): boolean {
  return /sandbox|test-stable|uat/i.test(HOST);
}
