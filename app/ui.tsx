"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Trophy,
  X,
  Eye,
  EyeOff,
  LockKeyhole,
  UserRound,
  ShieldCheck,
  CircleHelp,
  Globe2,
  LogIn,
  LoaderCircle,
  TriangleAlert,
  FolderOpen,
} from "lucide-react";
import { forbidden } from "@/lib/model";
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public field?: string,
  ) {
    super(message);
  }
}
export async function api(url: string, options?: RequestInit) {
  const response = await fetch(url, { cache: "no-store", ...options });
  const j = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new ApiError(
      j.error || "Server bilan aloqa uzildi.",
      response.status,
      j.field,
    );
  return j;
}
export function post(f: FormData) {
  return api("/api/portal", { method: "POST", body: f });
}
export function Brand() {
  return (
    <div className="brand">
      <span className="mark">
        <Trophy size={23} />
      </span>
      <span>
        Maktab <b>yutuqlari</b>
      </span>
    </div>
  );
}
export function Dialog({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = ref.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  return (
    <dialog
      className="dialog"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      aria-label={title}
    >
      <div className="split">
        <h2>{title}</h2>
        <button
          type="button"
          className="icon"
          aria-label="Yopish"
          onClick={close}
        >
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Empty({ text }: { text: string }) {
  return (
    <div className="empty">
      <FolderOpen />
      <p>{text}</p>
    </div>
  );
}
export function ErrorBox({ text }: { text: string }) {
  return (
    <p className="error" role="alert">
      <TriangleAlert size={18} />
      {text}
    </p>
  );
}
export function Password({
  initial = false,
  invalid = false,
}: {
  initial?: boolean;
  invalid?: boolean;
}) {
  const [open, set] = useState(false);
  return (
    <label>
      {" "}
      {initial ? "Yangi parol" : "Parol"}
      <span className="inputIcon">
        <LockKeyhole />
        <input
          name="password"
          autoComplete={initial ? "new-password" : "current-password"}
          type={open ? "text" : "password"}
          minLength={initial ? 12 : 1}
          maxLength={72}
          placeholder={initial ? "Kamida 12 ta belgi" : "Parolingizni kiriting"}
          required
          aria-invalid={invalid}
        />
        <button
          type="button"
          aria-label={open ? "Parolni yashirish" : "Parolni ko‘rsatish"}
          onClick={() => set(!open)}
        >
          {open ? <EyeOff /> : <Eye />}
        </button>
      </span>
    </label>
  );
}
export function Login({
  change = false,
  done,
  notice,
}: {
  change?: boolean;
  done: () => void;
  notice?: string;
}) {
  const [help, setHelp] = useState(false),
    [err, setErr] = useState(""),
    [field, setField] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <div className="loginPage">
      <header className="mast">
        <Brand />
        <div className="headBtns">
          <span className="language">
            <Globe2 size={16} /> O‘zbekcha
          </span>
          <button className="secondary" onClick={() => setHelp(true)}>
            <CircleHelp size={16} />
            Yordam
          </button>
        </div>
      </header>
      <main className="loginGrid">
        <section className="art">
          <div className="artCopy">
            <span className="eyebrow">
              <i />
              Ta’lim portali
            </span>
            <h1>
              Maktab
              <br />
              <em>yutuqlari.</em>
            </h1>
            <p>
              O‘quvchilarning olimpiada, sport va san’atdagi yutuqlari bir
              joyda.
            </p>
          </div>
        </section>
        <section className="loginBox">
          <div className="loginInner">
            <span className="tile">
              <LockKeyhole size={23} />
            </span>
            <h2>{change ? "Parolni yangilang" : "Tizimga kirish"}</h2>
            <p className="muted">
              {change
                ? "Birinchi kirishda o‘zingiz uchun yangi parol belgilang."
                : "Administrator bergan login va parolni kiriting."}
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (busy) return;
                setBusy(true);
                setErr("");
                setField("");
                const f = new FormData(e.currentTarget);
                f.set("op", change ? "change" : "login");
                try {
                  await post(f);
                  done();
                } catch (x) {
                  setErr(
                    x instanceof Error ? x.message : "Qayta urinib ko‘ring.",
                  );
                  if (x instanceof ApiError) setField(x.field || "");
                } finally {
                  setBusy(false);
                }
              }}
            >
              {!change && (
                <label>
                  Login
                  <span className="inputIcon">
                    <UserRound />
                    <input
                      name="login"
                      autoCapitalize="none"
                      autoCorrect="off"
                      autoComplete="username"
                      required
                      placeholder="Loginni kiriting"
                      aria-invalid={field === "login"}
                    />
                  </span>
                </label>
              )}
              <Password initial={change} invalid={field === "password"} />
              {(err || notice) && (
                <ErrorBox text={err || notice || forbidden} />
              )}
              <button className="primary" disabled={busy}>
                {busy ? <LoaderCircle className="spin" /> : <LogIn size={18} />}{" "}
                {busy
                  ? "Tekshirilmoqda…"
                  : change
                    ? "Yangi parolni saqlash"
                    : "Kirish"}
              </button>
            </form>
            <div className="restricted">
              <ShieldCheck size={18} /> Kirish huquqini administrator beradi.
            </div>
          </div>
        </section>
      </main>
      <footer className="foot">
        <span>© {new Date().getFullYear()} Maktab yutuqlari</span>
        <span>
          <LockKeyhole size={14} /> Yopiq portal
        </span>
      </footer>
      {help && (
        <Dialog title="Kirish bo‘yicha yordam" close={() => setHelp(false)}>
          <p>
            Login va vaqtinchalik parolni maktab administratoridan oling.
            Birinchi kirishda parolingizni almashtirasiz. Parol esdan chiqqan
            bo‘lsa, administrator yangisini bera oladi.
          </p>
          <button className="primary" onClick={() => setHelp(false)}>
            Tushunarli
          </button>
        </Dialog>
      )}
    </div>
  );
}
