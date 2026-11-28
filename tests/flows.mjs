import { chromium } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3000",
  prefix = "sinov." + randomBytes(4).toString("hex"),
  secret = () => randomBytes(24).toString("base64url");
const adminName = process.env.TEST_ADMIN_LOGIN || prefix + ".admin",
  adminTemp = process.env.TEST_ADMIN_PASSWORD || secret(),
  adminPassword = process.env.TEST_NEXT_PASSWORD || secret(),
  viewerName = prefix + ".user",
  temp = secret(),
  permanent = secret();
if (!process.env.TEST_ADMIN_LOGIN) {
  if (
    !["127.0.0.1", "localhost"].includes(
      new URL(process.env.SUPABASE_URL).hostname,
    )
  )
    throw Error("Tashqi bazada oldindan ajratilgan sinov adminini ko‘rsating.");
  const db = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
  const { error } = await db.auth.admin.createUser({
    email: adminName + "@login.maktab.invalid",
    password: adminTemp,
    email_confirm: true,
    app_metadata: { portal_login: adminName, portal_role: "admin" },
  });
  if (error) throw error;
}
const shotDir = process.env.SCREENSHOT_DIR || "test-results";
await fs.mkdir(shotDir, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  headless: true,
  proxy: process.env.TEST_PROXY
    ? { server: process.env.TEST_PROXY }
    : undefined,
  args: [
    ...(process.env.TEST_CA_SPKI
      ? ["--ignore-certificate-errors-spki-list=" + process.env.TEST_CA_SPKI]
      : []),
    "--no-sandbox",
    "--disable-dev-shm-usage",
  ],
});
const ac = await browser.newContext({ viewport: { width: 1440, height: 960 } }),
  vc = await browser.newContext({ viewport: { width: 390, height: 844 } });
const a = await ac.newPage(),
  v = await vc.newPage();
for (const p of [a, v]) p.setDefaultTimeout(40000);
const click = (p, n) => p.getByRole("button", { name: n, exact: true }).click();
async function snap(p, name) {
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({
    path: shotDir + "/" + name + ".png",
    animations: "disabled",
  });
}
async function enter(p, name, pw, change) {
  await p.goto(base);
  await p.locator("[name=login]").fill(name);
  await p.locator("[name=password]").fill(pw);
  await click(p, "Kirish");
  if (change) {
    await p.getByText("Parolni yangilang", { exact: true }).waitFor();
    await p.locator("[name=password]").fill(change);
    await click(p, "Yangi parolni saqlash");
  }
  await p.getByRole("heading", { name: "Maktablar", exact: true }).waitFor();
}
async function adminTab(title) {
  await a
    .getByRole("navigation", { name: "Boshqaruv bo‘limlari" })
    .getByRole("button", { name: title, exact: true })
    .click();
  await a.locator("section.adminBody h2").filter({ hasText: title }).waitFor();
}
async function fill(p, values) {
  for (const [k, value] of Object.entries(values)) {
    const field = p.locator('dialog [name="' + k + '"]');
    if ((await field.evaluate((e) => e.tagName)) === "SELECT")
      await field.selectOption(value);
    else await field.fill(value);
  }
}
async function create(title, values) {
  await adminTab(title);
  await click(a, "Qo‘shish");
  await fill(a, values);
  await click(a, "Saqlash");
  await a.locator("dialog").waitFor({ state: "hidden" });
}
async function data(p, mode = "portal") {
  const res = await p.request.get(base + "/api/portal?mode=" + mode);
  return { status: res.status(), ...(await res.json()) };
}
async function send(p, form) {
  const res = await p.request.post(base + "/api/portal", {
    headers: { Origin: base },
    multipart: form,
  });
  return { status: res.status(), ...(await res.json()) };
}
const schoolName = "Zarafshon ijod va fan maktabi " + prefix.slice(-4),
  pupilName = "Nilufar Yulduzova",
  longName = "Nilufar Yulduzova Oydinoy Ixtirochiqizi",
  internal = "Faqat administrator ko‘radigan to‘qima izoh";
try {
  await a.goto(base);
  await snap(a, "desktop-kirish");
  await v.goto(base);
  await snap(v, "mobil-kirish");
  await v.locator("[name=login]").fill(viewerName);
  await v.locator("[name=password]").fill(secret());
  await click(v, "Kirish");
  await v.getByText("Login yoki parol noto‘g‘ri.").waitFor();
  await enter(
    a,
    adminName,
    adminTemp,
    !process.env.TEST_ADMIN_LOGIN || process.env.TEST_FIRST_CHANGE === "true"
      ? adminPassword
      : null,
  );
  await click(a, "Boshqaruv");
  await create("Maktablar", { name: schoolName });
  let d = (await data(a, "admin")).data;
  const school = d.schools.find((x) => x.name === schoolName).id;
  const yearName = "2026/2027";
  if (!d.years.some((x) => x.name === yearName))
    await create("O‘quv yillari", { name: yearName });
  d = (await data(a, "admin")).data;
  const year = d.years.find((x) => x.name === yearName).id;
  for (const name of ["7-A", "7-B"])
    await create("Sinflar", { name, school_id: school, year_id: year });
  d = (await data(a, "admin")).data;
  const classes = d.classes.filter((x) => x.school_id === school),
    first = classes.find((x) => x.name === "7-A").id,
    second = classes.find((x) => x.name === "7-B").id;
  await create("O‘quvchilar", {
    name: pupilName,
    full_name: longName,
    class_id: first,
    note: internal,
    birthday: "2013-06-07",
  });
  d = (await data(a, "admin")).data;
  const pupil = d.students.find(
    (x) => x.name === pupilName && x.class_id === first,
  ).id;
  await create("Yutuqlar", {
    name: "Matematika olimpiadasi",
    student_id: pupil,
    result: "1-o‘rin",
    day: "2026-10-15",
    category: "Fan olimpiadasi",
    level: "Viloyat",
    description: "Masalalar yechish bo‘yicha viloyat bosqichi.",
  });
  const row = a
    .locator(".adminRow")
    .filter({ hasText: "Matematika olimpiadasi" })
    .filter({
      has: a.getByRole("button", { name: "E’lon qilish", exact: true }),
    })
    .first();
  await row.getByRole("button", { name: "E’lon qilish", exact: true }).click();
  await click(a, "Tasdiqlash");
  await a.locator("dialog").waitFor({ state: "hidden" });
  await create("Yutuqlar", {
    name: "Yopiq qoralama",
    student_id: pupil,
    result: "Finalchi",
    day: "2026-10-01",
  });
  await create("Foydalanuvchilar", { login: viewerName, password: temp });
  const userRow = a.locator(".adminRow").filter({ hasText: viewerName });
  await userRow.getByRole("button", { name: "Ruxsatlar" }).click();
  await fill(a, { scope: "class", class_id: first });
  await click(a, "Ruxsat berish");
  await a.locator("dialog").waitFor({ state: "hidden" });
  await enter(v, viewerName, temp, permanent);
  const viewer = await data(v);
  assert.equal(viewer.status, 200);
  assert.deepEqual(
    viewer.data.classes.map((x) => x.id),
    [first],
  );
  assert.equal(viewer.data.profiles, undefined);
  assert(!JSON.stringify(viewer).includes(internal));
  assert(!JSON.stringify(viewer).includes("Yopiq qoralama"));
  assert.equal((await data(v, "admin")).status, 403);
  assert.equal(
    (await v.request.get(base + "/api/portal?class=" + second)).status(),
    403,
  );
  assert.equal(
    (await send(v, { op: "save", table: "schools", name: "Ruxsatsiz" })).status,
    403,
  );
  await v.goto(base + "/admin");
  await v.getByRole("alert").waitFor();
  await click(v, "Maktablarga qaytish");
  await v.getByRole("button", { name: new RegExp(schoolName) }).click();
  await v.getByRole("button", { name: /7-A/ }).click();
  await v
    .getByRole("textbox", { name: "Ism bo‘yicha qidirish" })
    .fill("Nilufar");
  await v.getByRole("button", { name: new RegExp(pupilName) }).click();
  await v.getByRole("heading", { name: "Matematika olimpiadasi" }).waitFor();
  if (process.env.TEST_STORAGE === "1") {
    const current = (await data(a, "admin")).data.achievements.find(
      (x) => x.student_id === pupil && x.published,
    );
    const saved = {
      op: "save",
      table: "achievements",
      id: current.id,
      student_id: pupil,
      name: current.name,
      category: current.category,
      level: current.level,
      result: current.result,
      day: current.day,
      description: "Viloyat bosqichi.",
      published: "true",
    };
    const pdf = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n%%EOF");
    assert.equal(
      (
        await send(a, {
          ...saved,
          file: {
            name: "sinov.pdf",
            mimeType: "application/pdf",
            buffer: Buffer.from("invalid"),
          },
        })
      ).status,
      422,
    );
    assert.equal(
      (
        await send(a, {
          ...saved,
          file: { name: "sinov.pdf", mimeType: "application/pdf", buffer: pdf },
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await v.request.get(base + "/api/portal?mode=cert&id=" + current.id)
      ).status(),
      403,
    );
    assert.equal((await send(a, { ...saved, visible: "true" })).status, 200);
    const signed = await v.request.get(
      base + "/api/portal?mode=cert&id=" + current.id,
    );
    assert.equal(signed.status(), 200);
    const link = (await signed.json()).url;
    assert.equal((await v.request.get(link)).status(), 200);
    await v.reload();
    await v.getByRole("button", { name: "Sertifikatni ko‘rish" }).waitFor();
  }
  await snap(v, "mobil-yutuqlar");
  await click(v, "Orqaga");
  assert.equal(
    await v
      .getByRole("textbox", { name: "Ism bo‘yicha qidirish" })
      .inputValue(),
    "Nilufar",
  );
  for (const width of [360, 390, 768, 1440]) {
    for (const p of [a, v]) {
      await p.setViewportSize({ width, height: 900 });
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
        "Gorizontal siljish " + width,
      );
    }
  }
  await a.goto(base + "/maktablar");
  await a.getByText("Maktablar ro‘yxati").waitFor();
  await snap(a, "desktop-maktablar");
  await a.goto(base + "/maktablar?school=" + school + "&class=" + second);
  await a.getByText("Bu sinfga hali o‘quvchi qo‘shilmagan.").waitFor();
  d = (await data(a, "admin")).data;
  const u = d.accounts.find((x) => x.login === viewerName).id,
    perm = d.permissions.find((x) => x.user_id === u);
  assert.equal((await send(a, { op: "revoke", id: perm.id })).status, 200);
  assert.equal(
    (await v.request.get(base + "/api/portal?class=" + first)).status(),
    403,
  );
  assert.equal(
    (
      await send(a, {
        op: "access",
        scope: "class",
        class_id: first,
        user_id: u,
      })
    ).status,
    200,
  );
  assert.equal(
    (await send(a, { op: "toggle", id: u, active: "false" })).status,
    200,
  );
  assert([401, 403].includes((await data(v)).status));
  assert.equal(
    (await send(a, { op: "toggle", id: u, active: "true" })).status,
    200,
  );
  assert.equal(
    (
      await send(a, {
        op: "save",
        table: "students",
        id: pupil,
        class_id: second,
        name: pupilName,
        full_name: longName,
        note: internal,
      })
    ).status,
    200,
  );
  const moved = (await data(a, "admin")).data;
  assert.equal(moved.students.find((x) => x.id === pupil).class_id, second);
  assert.equal(
    moved.achievements.filter((x) => x.student_id === pupil).length,
    2,
  );
  assert(!(await data(v)).data.students.some((x) => x.id === pupil));
  assert.equal(
    (await send(a, { op: "reset", id: u, password: secret() })).status,
    200,
  );
  assert([401, 403].includes((await data(v)).status));
  assert(
    moved.audit.some((x) => x.who === adminName && x.entity === "permissions"),
  );
  console.log("Sertifikat sinovi:", process.env.TEST_STORAGE === "1");
  console.log(
    "PASS: login, invalid password, first password, admin creation and publish, scoped reader, draft/profile isolation, access removal, deactivation, transfer, reset, audit, search return, empty list and responsive bounds.",
  );
} catch (e) {
  console.error("At", a.url(), v.url());
  console.error(
    "Admin UI:",
    (await a.locator("body").innerText()).slice(-1600),
  );
  console.error("User UI:", (await v.locator("body").innerText()).slice(-900));
  throw e;
} finally {
  await browser.close();
}
