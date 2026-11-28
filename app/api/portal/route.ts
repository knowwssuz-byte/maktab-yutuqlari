import { NextRequest, NextResponse } from "next/server";
import { createHash, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import {
  adminOnly,
  check,
  db,
  identity,
  Problem,
  sessionCookies,
} from "@/lib/server";
import {
  categories,
  forbidden,
  labels,
  levels,
  type Store,
  type Row,
} from "@/lib/model";
export const dynamic = "force-dynamic";
const columns: Record<string, string> = {
  schools: "id,name,archived",
  years: "id,name,archived",
  classes: "id,name,school_id,year_id,archived",
  students: "id,name,class_id,archived",
  achievements:
    "id,name,student_id,category,level,result,day,description,published",
  certificates: "id,visible",
  profiles: "id,full_name,birthday,note",
  accounts: "id,login,role,active,must_change",
  permissions: "id,user_id,school_id,class_id",
  audit: "id,at,who,action,entity,target",
};
const json = (value: unknown, status = 200) =>
  NextResponse.json(value, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const failure = (e: unknown) =>
  e instanceof Problem
    ? json({ error: e.message, field: e.field }, e.status)
    : json({ error: "Server bilan bog‘lanib bo‘lmadi." }, 503);
export async function GET(req: NextRequest) {
  try {
    const { client, account, token } = await identity();
    const p = req.nextUrl.searchParams,
      mode = p.get("mode");
    if (account.must_change || mode === "me") return json({ account });
    if (mode === "admin") adminOnly(account);
    if (mode === "cert") {
      const { data, error } = await client
        .from("maktab_certificates")
        .select("path")
        .eq("id", uuid(p.get("id")))
        .maybeSingle();
      check(error);
      if (!data) throw new Problem(403, forbidden);
      const signed = await db(token, true)
        .storage.from("maktab-sertifikatlar")
        .createSignedUrl(data.path, 45);
      if (signed.error) throw new Problem(403, forbidden);
      return json({ url: signed.data.signedUrl });
    }
    const privileged = mode === "admin",
      data: Store = {};
    // Returned rows always use the caller's access token, including admin queries.
    const tables = privileged
      ? Object.keys(columns)
      : [
          "schools",
          "years",
          "classes",
          "students",
          "achievements",
          "certificates",
          ...(account.role === "admin" ? ["profiles"] : []),
        ];
    await Promise.all(
      tables.map(async (table) => {
        let start = 0;
        const rows: Row[] = [];
        do {
          let q = client.from("maktab_" + table).select(columns[table]);
          if (
            !privileged &&
            ["schools", "classes", "students", "years"].includes(table)
          )
            q = q.eq("archived", false);
          if (!privileged && table === "profiles") {
            const sid = p.get("student");
            if (!sid) {
              data[table] = [];
              return;
            }
            q = q.eq("id", uuid(sid));
          }
          q =
            table === "audit"
              ? q.order("at", { ascending: false })
              : q.order("id");
          const { data: batch, error } = await q.range(start, start + 499);
          check(error);
          rows.push(...((batch || []) as unknown as Row[]));
          if ((batch?.length || 0) < 500 || table === "audit") break;
          start += 500;
        } while (true);
        data[table] = rows;
      }),
    );
    for (const [param, table] of [
      ["school", "schools"],
      ["class", "classes"],
      ["student", "students"],
    ]) {
      if (p.has(param) && !data[table]?.some((x) => x.id === p.get(param)))
        throw new Problem(403, forbidden);
    }
    return json({ account, data });
  } catch (e) {
    return failure(e);
  }
}
function uuid(v: unknown) {
  if (
    typeof v !== "string" ||
    !/^([\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12})$/i.test(v)
  )
    throw new Problem(422, "Yozuvni tanlang.");
  return v;
}
function typeOfFile(b: Buffer) {
  if (b.subarray(0, 5).toString() === "%PDF-")
    return ["pdf", "application/pdf"];
  if (b.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")))
    return ["png", "image/png"];
  if (b.subarray(0, 3).equals(Buffer.from([255, 216, 255])))
    return ["jpg", "image/jpeg"];
  if (
    b.subarray(0, 4).toString() === "RIFF" &&
    b.subarray(8, 12).toString() === "WEBP"
  )
    return ["webp", "image/webp"];
}
export async function POST(req: NextRequest) {
  try {
    if (
      req.headers.get("origin") !== req.nextUrl.origin &&
      req.headers.get("origin") !== "https://" + req.headers.get("host") &&
      req.headers.get("origin") !== "http://" + req.headers.get("host")
    )
      throw new Problem(403, "So‘rov manbasi tasdiqlanmadi.");
    if (Number(req.headers.get("content-length") || 0) > 3_350_000)
      throw new Problem(413, "Fayl hajmi 3 MB dan oshmasin.", "file");
    const f = await req.formData();
    const val = (key: string) => String(f.get(key) ?? "").trim();
    const field = (key: string, max = 180) => {
      const v = val(key);
      if (!v || v.length > max)
        throw new Problem(
          422,
          (labels[key] || key) + " maydonini tekshiring.",
          key,
        );
      return v;
    };
    const ident = (key: string) => {
      try {
        return uuid(val(key));
      } catch {
        throw new Problem(422, (labels[key] || key) + "ni tanlang.", key);
      }
    };
    const yes = (key: string) => val(key) === "on" || val(key) === "true";
    const op = val("op"),
      table = val("table");
    const login = () => {
      const s = val("login").toLowerCase();
      if (!/^[a-z0-9][a-z0-9_.-]{2,47}$/.test(s))
        throw new Problem(
          422,
          "Login uchun 3–48 ta lotin harfi, raqam, nuqta, chiziqcha yoki pastki chiziq kiriting.",
          "login",
        );
      return s;
    };
    const password = () => {
      const s = String(f.get("password") || "");
      if (s.length < 12 || s.length > 72)
        throw new Problem(
          422,
          "Parol 12–72 belgidan iborat bo‘lsin.",
          "password",
        );
      return s;
    };
    if (op === "logout") {
      const token = (await cookies()).get("portal_access")?.value;
      if (token) await db(token, true).auth.admin.signOut(token, "local");
      await sessionCookies(null);
      return json({ ok: true });
    }
    if (op === "login") {
      const name = login(),
        ip =
          req.headers.get("x-vercel-forwarded-for")?.split(",")[0] || "local";
      const service = db(undefined, true);
      for (const [scope, max] of [
        [name, 18],
        ["ip:" + ip, 180],
      ] as const) {
        const { data, error } = await service.rpc("maktab_login_slot", {
          bucket: createHash("sha256").update(scope).digest("hex"),
          maximum: max,
        });
        check(error);
        if (!data)
          throw new Problem(
            429,
            "Urinishlar ko‘paydi. 10 daqiqadan keyin qayta urining.",
          );
      }
      const { data, error } = await db().auth.signInWithPassword({
        email: name + "@login.maktab.invalid",
        password: String(f.get("password") || ""),
      });
      if (error || !data.session)
        throw new Problem(401, "Login yoki parol noto‘g‘ri.", "password");
      const ac = await db(data.session.access_token)
        .from("maktab_accounts")
        .select("id")
        .eq("id", data.user.id)
        .maybeSingle();
      check(ac.error);
      if (!ac.data) throw new Problem(403, forbidden);
      await sessionCookies(data.session);
      return json({ ok: true });
    }
    const { client, account, token } = await identity();
    if (op === "change") {
      const next = password();
      const result = await fetch(process.env.SUPABASE_URL + "/auth/v1/user", {
        method: "PUT",
        headers: {
          apikey: process.env.SUPABASE_ANON_KEY!,
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ password: next }),
        cache: "no-store",
      });
      if (!result.ok)
        throw new Problem(
          422,
          "Oldingisidan farqli, kuchliroq parol tanlang.",
          "password",
        );
      return json({ ok: true });
    }
    adminOnly(account);
    const id = val("id") ? ident("id") : null;
    if (op === "createUser" || op === "reset") {
      const auth = db(token, true).auth.admin;
      if (op === "createUser") {
        const name = login();
        const { error } = await auth.createUser({
          email: name + "@login.maktab.invalid",
          password: password(),
          email_confirm: true,
          app_metadata: {
            portal_login: name,
            portal_role: "viewer",
            portal_actor: account.id,
          },
        });
        if (error)
          throw new Problem(
            422,
            "Hisob yaratilmadi. Login va parolni tekshiring.",
            "login",
          );
      } else {
        const target = await client
          .from("maktab_accounts")
          .select("role")
          .eq("id", ident("id"))
          .maybeSingle();
        check(target.error);
        if (target.data?.role !== "viewer") throw new Problem(403, forbidden);
        const r = await auth.updateUserById(id!, {
          password: password(),
          app_metadata: {
            portal_reset: randomUUID(),
            portal_actor: account.id,
          },
        });
        if (r.error)
          throw new Problem(422, "Parolni yangilab bo‘lmadi.", "password");
      }
      return json({ ok: true });
    }
    if (op === "access") {
      const scope = val("scope") === "school" ? "school_id" : "class_id";
      const r = await client
        .from("maktab_permissions")
        .insert({ user_id: ident("user_id"), [scope]: ident(scope) });
      check(r.error);
    } else if (op === "revoke") {
      const r = await client
        .from("maktab_permissions")
        .delete()
        .eq("id", ident("id"))
        .select("id")
        .single();
      check(r.error);
    } else if (op === "toggle") {
      const r = await client
        .from("maktab_accounts")
        .update({ active: yes("active") })
        .eq("id", ident("id"))
        .eq("role", "viewer")
        .select("id")
        .single();
      check(r.error);
    } else if (
      op === "archive" &&
      ["schools", "years", "classes", "students"].includes(table)
    ) {
      const r = await client
        .from("maktab_" + table)
        .update({ archived: yes("archived") })
        .eq("id", ident("id"))
        .select("id")
        .single();
      check(r.error);
    } else if (op === "publish") {
      const r = await client
        .from("maktab_achievements")
        .update({ published: yes("published") })
        .eq("id", ident("id"))
        .select("id")
        .single();
      check(r.error);
    } else if (
      op === "save" &&
      ["schools", "years", "classes"].includes(table)
    ) {
      const name = field("name");
      if (
        table === "years" &&
        (!/^\d{4}\/\d{4}$/.test(name) ||
          +name.slice(5) !== +name.slice(0, 4) + 1)
      )
        throw new Problem(
          422,
          "O‘quv yilini 2026/2027 shaklida kiriting.",
          "name",
        );
      if (table === "classes" && !/^([1-9]|1[01])-[A-Z]$/.test(name))
        throw new Problem(422, "Sinfni 7-A shaklida kiriting.", "name");
      const values: Record<string, string> =
        table === "classes"
          ? { name, school_id: ident("school_id"), year_id: ident("year_id") }
          : { name };
      const r = await (
        id
          ? client
              .from("maktab_" + table)
              .update(values)
              .eq("id", id)
          : client.from("maktab_" + table).insert(values)
      )
        .select("id")
        .single();
      check(r.error);
    } else if (op === "save" && table === "students") {
      const r = await client.rpc("maktab_save_student", {
        record_id: id,
        classroom: ident("class_id"),
        display_name: field("name"),
        legal_name: field("full_name", 220),
        birth: val("birthday") || null,
        notes: val("note"),
      });
      check(r.error);
    } else if (op === "save" && table === "achievements") {
      const args = {
        record_id: id,
        pupil: ident("student_id"),
        title: field("name", 200),
        kind: field("category"),
        tier: field("level"),
        outcome: field("result", 160),
        event_date: field("day"),
        details: val("description"),
        live: yes("published"),
        share_file: yes("visible"),
      };
      if (!categories.includes(args.kind) || !levels.includes(args.tier))
        throw new Problem(422, "Toifa va darajani tekshiring.");
      const file = f.get("file");
      let path: string | null = null;
      if (file instanceof File && file.size) {
        if (file.size > 3145728)
          throw new Problem(413, "Fayl hajmi 3 MB dan oshmasin.", "file");
        const bytes = Buffer.from(await file.arrayBuffer()),
          kind = typeOfFile(bytes);
        if (!kind || kind[1] !== file.type)
          throw new Problem(
            422,
            "PDF, JPG, PNG yoki WebP faylini tanlang.",
            "file",
          );
        path = randomUUID() + "." + kind[0];
        const r = await db(token, true)
          .storage.from("maktab-sertifikatlar")
          .upload(path, bytes, { contentType: kind[1] });
        if (r.error)
          throw new Problem(503, "Sertifikatni yuklab bo‘lmadi.", "file");
      }
      const old =
        path && id
          ? await client
              .from("maktab_certificates")
              .select("path")
              .eq("id", id)
              .maybeSingle()
          : null;
      const r = await client.rpc("maktab_save_achievement", {
        ...args,
        object_path: path,
      });
      if (r.error && path)
        await db(token, true)
          .storage.from("maktab-sertifikatlar")
          .remove([path]);
      check(r.error);
      if (old?.data?.path)
        await db(token, true)
          .storage.from("maktab-sertifikatlar")
          .remove([old.data.path]);
    } else throw new Problem(400, "Amal tanilmadi.");
    return json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}
