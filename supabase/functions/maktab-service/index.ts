// Deno / Supabase Edge Function. Only the portal server can call the allowlisted operations.
const url = Deno.env.get("SUPABASE_URL")!;
const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
const deny = () => new Response(null, { status: 403 });
const headers = (key: string, jwt = key) => ({
  apikey: key,
  Authorization: "Bearer " + jwt,
  "Content-Type": "application/json",
});
async function rpc(name: string, args: Record<string, unknown>) {
  const r = await fetch(url + "/rest/v1/rpc/" + name, {
    method: "POST",
    headers: headers(service),
    body: JSON.stringify(args),
  });
  return r.ok ? await r.json() : null;
}
Deno.serve(async (req) => {
  try {
    const key = req.headers.get("x-maktab-key") || "";
    if (key.length !== 64) return deny();
    const digest = [
      ...new Uint8Array(
        await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)),
      ),
    ]
      .map((n) => n.toString(16).padStart(2, "0"))
      .join("");
    if ((await rpc("maktab_bridge_ok", { fingerprint: digest })) !== true)
      return deny();
    const target = new URL(req.url).searchParams.get("target") || "",
      method = req.method,
      jwt = req.headers.get("x-maktab-user") || "";
    if (target === "/rest/v1/rpc/maktab_login_slot" && method === "POST") {
      const body = await req.json();
      if (
        !/^[a-f0-9]{64}$/.test(body.bucket) ||
        ![18, 180].includes(body.maximum)
      )
        return deny();
      return Response.json(
        await rpc("maktab_login_slot", {
          bucket: body.bucket,
          maximum: body.maximum,
        }),
      );
    }
    if (target === "/bootstrap" && method === "POST") {
      const { login, password } = await req.json();
      if (
        !/^[a-z0-9][a-z0-9_.-]{2,47}$/.test(login) ||
        typeof password !== "string" ||
        password.length < 12 ||
        password.length > 72
      )
        return deny();
      if (
        (await rpc("maktab_consume_admin_invite", { wanted: login })) !== true
      )
        return deny();
      const r = await fetch(url + "/auth/v1/admin/users", {
        method: "POST",
        headers: headers(service),
        body: JSON.stringify({
          email: login + "@login.maktab.invalid",
          password,
          email_confirm: true,
          app_metadata: { portal_role: "admin", portal_login: login },
        }),
      });
      return Response.json({ ok: r.ok }, { status: r.ok ? 200 : 400 });
    }
    if (!jwt) return deny();
    const user = await fetch(url + "/auth/v1/user", {
      headers: headers(anon, jwt),
    });
    if (!user.ok) return deny();
    const { id } = await user.json();
    if (target === "/auth/v1/logout?scope=local" && method === "POST")
      return fetch(url + target, { method, headers: headers(anon, jwt) });
    const sign = target.match(
      /^\/storage\/v1\/object\/sign\/maktab-sertifikatlar\/([a-f0-9-]{36}\.(?:pdf|jpg|webp|png))$/,
    );
    if (sign && method === "POST") {
      const visible = await fetch(
        url + "/rest/v1/maktab_certificates?select=id&path=eq." + sign[1],
        { headers: headers(anon, jwt) },
      );
      if (!visible.ok || !(await visible.json()).length) return deny();
      return fetch(url + target, {
        method,
        headers: headers(service),
        body: JSON.stringify({ expiresIn: 45 }),
      });
    }
    const role = await fetch(
      url +
        "/rest/v1/maktab_accounts?select=id,role,must_change,active&id=eq." +
        encodeURIComponent(id),
      { headers: headers(anon, jwt) },
    );
    if (!role.ok) return deny();
    const [actor] = await role.json();
    if (actor?.role !== "admin" || !actor.active || actor.must_change)
      return deny();
    if (target === "/auth/v1/admin/users" && method === "POST") {
      const v = await req.json(),
        m = v.app_metadata;
      if (
        !m ||
        !/^[a-z0-9][a-z0-9_.-]{2,47}$/.test(m.portal_login) ||
        v.email !== m.portal_login + "@login.maktab.invalid" ||
        typeof v.password !== "string" ||
        v.password.length < 12 ||
        v.password.length > 72
      )
        return deny();
      return fetch(url + target, {
        method,
        headers: headers(service),
        body: JSON.stringify({
          email: v.email,
          password: v.password,
          email_confirm: true,
          app_metadata: {
            portal_login: m.portal_login,
            portal_role: "viewer",
            portal_actor: id,
          },
        }),
      });
    }
    const reset = target.match(/^\/auth\/v1\/admin\/users\/([0-9a-f-]{36})$/);
    if (reset && method === "PUT") {
      const rows = await fetch(
        url + "/rest/v1/maktab_accounts?select=role&id=eq." + reset[1],
        { headers: headers(anon, jwt) },
      );
      if (!rows.ok || (await rows.json())[0]?.role !== "viewer") return deny();
      const { password } = await req.json();
      if (
        typeof password !== "string" ||
        password.length < 12 ||
        password.length > 72
      )
        return deny();
      return fetch(url + target, {
        method,
        headers: headers(service),
        body: JSON.stringify({
          password,
          app_metadata: { portal_reset: crypto.randomUUID(), portal_actor: id },
        }),
      });
    }
    if (
      /^\/storage\/v1\/object\/maktab-sertifikatlar\/[a-f0-9-]{36}\.(pdf|jpg|webp|png)$/.test(
        target,
      ) &&
      method === "POST"
    ) {
      const bytes = await req.arrayBuffer();
      if (bytes.byteLength > 3145728) return deny();
      return fetch(url + target, {
        method,
        headers: {
          ...headers(service),
          "Content-Type":
            req.headers.get("content-type") || "application/octet-stream",
        },
        body: bytes,
      });
    }
    if (
      target === "/storage/v1/object/maktab-sertifikatlar" &&
      method === "DELETE"
    ) {
      const { prefixes } = await req.json();
      if (
        !Array.isArray(prefixes) ||
        prefixes.length !== 1 ||
        !/^([a-f0-9-]{36})\.(pdf|jpg|webp|png)$/.test(prefixes[0])
      )
        return deny();
      return fetch(url + target, {
        method,
        headers: headers(service),
        body: JSON.stringify({ prefixes }),
      });
    }
    return deny();
  } catch {
    return new Response(null, { status: 500 });
  }
});
