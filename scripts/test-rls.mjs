import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { randomUUID } from "node:crypto";
const db = new PGlite();
try {
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
create schema auth;create schema storage;
create table auth.users(id uuid primary key,email text,raw_app_meta_data jsonb,encrypted_password text);
create table auth.sessions(id uuid primary key,user_id uuid,created_at timestamptz);
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
grant usage on schema auth,storage to anon,authenticated,service_role;
create table storage.buckets(id text,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid,bucket_id text,name text);
alter table storage.objects enable row level security;grant select on storage.objects to authenticated;`);
  for (const f of (await fs.readdir("supabase/migrations")).sort())
    await db.exec(await fs.readFile("supabase/migrations/" + f, "utf8"));
  const admin = randomUUID(),
    viewer = randomUUID(),
    outside = randomUUID();
  for (const [id, role, login] of [
    [admin, "admin", "admin.test"],
    [viewer, "viewer", "viewer.test"],
  ]) {
    await db.query("insert into auth.users values($1,$2,$3,$4)", [
      id,
      login + "@login.maktab.invalid",
      JSON.stringify({ portal_role: role, portal_login: login }),
      "test-hash",
    ]);
    await db.query("update auth.users set encrypted_password=$2 where id=$1", [
      id,
      "changed-test-hash",
    ]);
  }
  await db.query("insert into auth.users(id,email) values($1,$2)", [
    outside,
    "outside@example.invalid",
  ]);
  const as = async (id) => {
    await db.exec("reset role;set role authenticated");
    await db.query("select set_config('request.jwt.claims',$1,false)", [
      JSON.stringify({ sub: id, role: "authenticated" }),
    ]);
  };
  const add = async (sql, args) =>
    (await db.query(sql + " returning id", args)).rows[0].id;
  await as(admin);
  const school = await add("insert into maktab_schools(name) values($1)", [
      "Sinov maktabi",
    ]),
    year = await add("insert into maktab_years(name) values($1)", [
      "2026/2027",
    ]);
  const classes = [];
  for (const name of ["6-A", "7-A"])
    classes.push(
      await add(
        "insert into maktab_classes(name,year_id,school_id) values($1,$2,$3)",
        [name, year, school],
      ),
    );
  const pupil = (
    await db.query("select maktab_save_student(null,$1,$2,$3,null,$4) id", [
      classes[0],
      "Oydin",
      "Oydin Sinovqizi",
      "Shaxsiy",
    ])
  ).rows[0].id;
  const awards = [];
  for (const live of [true, false])
    awards.push(
      (
        await db.query(
          "select maktab_save_achievement(null,$1,'Yutuq','Sport','Tuman','1-o‘rin',current_date,'', $2,$3,false) id",
          [pupil, live, randomUUID() + ".pdf"],
        )
      ).rows[0].id,
    );
  const grant = await add(
    "insert into maktab_permissions(user_id,class_id) values($1,$2)",
    [viewer, classes[0]],
  );
  const rows = async (table) =>
    (await db.query("select * from public.maktab_" + table)).rows;
  await as(viewer);
  assert.equal((await rows("classes")).length, 1);
  assert.equal((await rows("profiles")).length, 0);
  assert.equal((await rows("certificates")).length, 0);
  assert.deepEqual(
    (await rows("achievements")).map((x) => x.id),
    [awards[0]],
  );
  await assert.rejects(() =>
    db.query("insert into maktab_schools(name) values('Sinov')"),
  );
  await as(admin);
  await db.query("update maktab_certificates set visible=true");
  await as(viewer);
  assert.deepEqual(
    (await rows("certificates")).map((x) => x.id),
    [awards[0]],
  );
  await as(admin);
  await db.query("delete from maktab_permissions where id=$1", [grant]);
  await as(viewer);
  assert.equal((await rows("students")).length, 0);
  await as(admin);
  await db.query(
    "insert into maktab_permissions(user_id,school_id) values($1,$2)",
    [viewer, school],
  );
  await as(viewer);
  assert.equal((await rows("classes")).length, 2);
  await as(admin);
  await db.query("update maktab_accounts set active=false where id=$1", [
    viewer,
  ]);
  await as(viewer);
  for (const t of [
    "schools",
    "classes",
    "students",
    "profiles",
    "achievements",
    "certificates",
    "audit",
  ])
    assert.equal((await rows(t)).length, 0);
  await as(outside);
  assert.equal((await rows("accounts")).length, 0);
  assert.equal((await rows("schools")).length, 0);
  await db.exec("reset role");
  await assert.rejects(() =>
    db.query("insert into auth.users(id,email) values($1,$2)", [
      randomUUID(),
      "uninvited@login.maktab.invalid",
    ]),
  );
  assert.equal(
    (
      await db.query("select count(*) count from auth.users where id=$1", [
        outside,
      ])
    ).rows[0].count,
    1,
  );
  console.log(
    "PASS: portal roles, shared Auth isolation, school/class grants, private fields, drafts, private certificates, revocation, deactivation and scoped signup.",
  );
} finally {
  await db.close();
}
