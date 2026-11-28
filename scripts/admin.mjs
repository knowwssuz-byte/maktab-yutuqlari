import { createClient } from "@supabase/supabase-js";
import { Writable } from "node:stream";
import { createInterface } from "node:readline/promises";
const login = process.argv[2]?.toLowerCase();
if (!login || !/^[a-z0-9][a-z0-9_.-]{2,47}$/.test(login))
  throw Error("Loginni ko‘rsating: npm run admin:create -- maktab.admin");
if (!process.stdin.isTTY)
  throw Error("Parolni interaktiv terminalda kiriting.");
const db = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const rl = createInterface({
  input: process.stdin,
  output: new Writable({
    write(_c, _enc, cb) {
      cb();
    },
  }),
  terminal: true,
});
process.stdout.write("Vaqtinchalik parol (12–72 belgi, ekranda ko‘rinmaydi): ");
const password = await rl.question("");
rl.close();
process.stdout.write("\n");
if (password.length < 12 || password.length > 72)
  throw Error("Parol uzunligini tekshiring.");
const { error } = await db.auth.admin.createUser({
  email: login + "@login.maktab.invalid",
  password,
  email_confirm: true,
  app_metadata: { portal_role: "admin", portal_login: login },
});
if (error)
  throw Error("Admin yaratilmadi. Ulanish, migratsiya va loginni tekshiring.");
console.log("Admin yaratildi. Birinchi kirishda yangi parol belgilang.");
