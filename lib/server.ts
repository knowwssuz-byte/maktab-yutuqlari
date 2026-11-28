import "server-only";
import { createClient, type Session } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { forbidden, type Row } from "./model";
export class Problem extends Error {
  constructor(
    public status: number,
    message: string,
    public field?: string,
  ) {
    super(message);
  }
}
export function db(token?: string, privileged = false) {
  const url = process.env.SUPABASE_URL,
    bridge =
      privileged && !process.env.SUPABASE_SERVICE_ROLE_KEY
        ? process.env.PORTAL_BRIDGE_KEY
        : undefined;
  const key =
    privileged && !bridge
      ? process.env.SUPABASE_SERVICE_ROLE_KEY
      : process.env.SUPABASE_ANON_KEY;
  if (!url || !key)
    throw new Problem(503, "Portal bazasiga ulanish hali sozlanmagan.");
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: token && !privileged ? { Authorization: "Bearer " + token } : {},
      fetch: (input, opt) => {
        if (!bridge) return fetch(input, { ...opt, cache: "no-store" });
        const dest = new URL(String(input));
        const h = new Headers(opt?.headers);
        h.set("x-maktab-key", bridge);
        if (token) h.set("x-maktab-user", token);
        h.set("Authorization", "Bearer " + key);
        return fetch(
          url +
            "/functions/v1/maktab-service?target=" +
            encodeURIComponent(dest.pathname + dest.search),
          { ...opt, headers: h, cache: "no-store" },
        );
      },
    },
  });
}
export async function sessionCookies(session: Session | null) {
  const jar = await cookies();
  const secure =
    process.env.VERCEL === "1" || process.env.COOKIE_SECURE === "true";
  for (const [key, value] of [
    ["portal_access", session?.access_token],
    ["portal_refresh", session?.refresh_token],
  ] as const) {
    jar.set(key, value || "", {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: "/",
      maxAge: value ? 60 * 60 * 24 * 7 : 0,
    });
  }
}
export async function identity() {
  const jar = await cookies();
  let token = jar.get("portal_access")?.value;
  if (!token) throw new Problem(401, "Tizimga kiring.");
  const auth = db();
  let {
    data: { user },
  } = await auth.auth.getUser(token);
  if (!user) {
    const refresh = jar.get("portal_refresh")?.value;
    if (!refresh) throw new Problem(401, "Sessiya tugadi. Qayta kiring.");
    const { data, error } = await auth.auth.refreshSession({
      refresh_token: refresh,
    });
    if (error || !data.session)
      throw new Problem(401, "Sessiya tugadi. Qayta kiring.");
    await sessionCookies(data.session);
    token = data.session.access_token;
    user = data.user;
  }
  if (!user) throw new Problem(401, "Tizimga kiring.");
  const client = db(token);
  const { data: account, error } = await client
    .from("maktab_accounts")
    .select("id,login,role,active,must_change")
    .eq("id", user.id)
    .maybeSingle();
  check(error);
  if (!account?.active) throw new Problem(403, forbidden);
  return { client, account: account as Row, token };
}
type DbError = { code?: string; message?: string } | null;
export function check(e: DbError) {
  if (!e) return;
  if (e.code === "23505")
    throw new Problem(409, "Bunday yozuv allaqachon mavjud.");
  if (e.code === "23503")
    throw new Problem(422, "Bog‘langan yozuvni tekshiring.");
  if (e.code === "42501") throw new Problem(403, forbidden);
  if (e.code === "23514" || e.code === "22P02" || e.code === "22007")
    throw new Problem(422, "Kiritilgan qiymatni tekshiring.");
  throw new Problem(
    500,
    "Ma’lumotni qayta ishlashda xato yuz berdi. Qayta urinib ko‘ring.",
  );
}
export function adminOnly(a: Row) {
  if (a.role !== "admin" || a.must_change) throw new Problem(403, forbidden);
}
