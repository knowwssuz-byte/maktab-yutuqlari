"use client";
import { useState } from "react";
import {
  Building2,
  CalendarDays,
  BookOpen,
  Users,
  Trophy,
  UserRoundCog,
  History,
  Plus,
  Search,
  Pencil,
  Archive,
  RotateCcw,
  KeyRound,
  ShieldCheck,
  Eye,
  AlertCircle,
} from "lucide-react";
import {
  type Row,
  type Store,
  type Section,
  sections,
  labels,
  categories,
  levels,
  formatDate,
} from "@/lib/model";
import { Dialog, Empty, ErrorBox, ApiError, post } from "./ui";
import { Award, type Nav } from "./portal";
const icons = {
  schools: Building2,
  years: CalendarDays,
  classes: BookOpen,
  students: Users,
  achievements: Trophy,
  accounts: UserRoundCog,
  audit: History,
};
const singular: Record<Section, string> = {
  schools: "Maktab",
  years: "O‘quv yili",
  classes: "Sinf",
  students: "O‘quvchi",
  achievements: "Yutuq",
  accounts: "Foydalanuvchi",
  audit: "Amal",
};
const relations: Record<string, string> = {
  school_id: "schools",
  year_id: "years",
  class_id: "classes",
  student_id: "students",
};
type Task = {
  kind: string;
  row: Row;
  title: string;
  values?: Record<string, string>;
};
const blank: Row = { id: "" };
function detail(d: Store, s: Section, r: Row) {
  const lookup = (t: string, id?: string) =>
    d[t]?.find((x) => x.id === id)?.name;
  if (s === "classes")
    return [lookup("schools", r.school_id), lookup("years", r.year_id)]
      .filter(Boolean)
      .join(" · ");
  if (s === "students") {
    const c = d.classes.find((x) => x.id === r.class_id);
    return [lookup("schools", c?.school_id), c?.name]
      .filter(Boolean)
      .join(" · ");
  }
  if (s === "achievements")
    return [lookup("students", r.student_id), r.level, r.result]
      .filter(Boolean)
      .join(" · ");
  if (s === "accounts")
    return r.role === "admin" ? "Administrator" : "Oddiy foydalanuvchi";
  if (s === "audit")
    return [
      formatDate(r.at),
      r.at &&
        new Date(r.at).toLocaleTimeString("uz", { timeZone: "Asia/Tashkent" }),
      r.who,
      r.target,
    ].join(" · ");
  return r.archived ? "Arxivda" : "Faol";
}
const auditNames: Record<string, string> = {
  ...sections,
  profiles: "Shaxsiy profil",
  permissions: "Ruxsat",
  certificates: "Sertifikat",
};
const verbs: Record<string, string> = {
  INSERT: "Qo‘shildi",
  UPDATE: "Yangilandi",
  DELETE: "Olib tashlandi",
};
export default function Admin({
  data: d,
  query,
  nav,
  refresh,
}: {
  data: Store;
  query: URLSearchParams;
  nav: Nav;
  refresh: () => void;
}) {
  const s = (
    Object.hasOwn(sections, query.get("tab") || "")
      ? query.get("tab")
      : "schools"
  ) as Section;
  const [task, setTask] = useState<Task | null>(null),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState(""),
    [bad, setBad] = useState(""),
    [preview, setPreview] = useState<Row | null>(null),
    [scope, setScope] = useState("school");
  const change = (entries: Record<string, string>) => {
    const p = new URLSearchParams(query);
    for (const [k, v] of Object.entries(entries))
      if (v) p.set(k, v);
      else p.delete(k);
    nav("/admin", p);
  };
  const open = (t: Task) => {
    setTask(t);
    setErr("");
    setBad("");
    setScope("school");
    setPreview(null);
  };
  const close = () => {
    if (!busy) setTask(null);
  };
  const act = (
    row: Row,
    kind: string,
    title: string,
    values?: Record<string, string>,
  ) => open({ row, kind, title, values });
  const search = query.get("q") || "",
    filter = query.get("filter") || "all";
  const records = (d[s] || [])
    .filter((r) => {
      const txt = [
        r.name,
        r.login,
        r.who,
        r.target,
        r.entity && auditNames[r.entity],
        detail(d, s, r),
      ]
        .join(" ")
        .toLocaleLowerCase("uz");
      return (
        txt.includes(search.toLocaleLowerCase("uz")) &&
        (filter === "all" ||
          (s === "achievements"
            ? (filter === "active") === r.published
            : s === "accounts"
              ? (filter === "active") === r.active
              : (filter === "archive") === !!r.archived))
      );
    })
    .sort((a, b) =>
      s === "audit"
        ? String(b.at).localeCompare(String(a.at))
        : (a.name || a.login || "").localeCompare(
            b.name || b.login || "",
            "uz",
            { numeric: true },
          ),
    );
  const pages = Math.max(1, Math.ceil(records.length / 20)),
    page = Math.min(pages, Math.max(1, Number(query.get("page")) || 1)),
    r = task?.row || blank;
  const profile = d.profiles?.find((x) => x.id === r.id),
    cert = d.certificates?.find((x) => x.id === r.id);
  const vals = {
    ...r,
    ...(s === "students" ? profile : {}),
    visible: cert?.visible,
  } as Record<string, unknown>;
  function field(
    k: string,
    type = "text",
    required = true,
    placeholder?: string,
  ) {
    const opts = k === "category" ? categories : k === "level" ? levels : null;
    const value = String(vals[k] ?? "");
    const label =
      s === "students" && k === "name" ? "Ko‘rinadigan ism" : labels[k] || k;
    const common = {
      name: k,
      required,
      "aria-invalid": bad === k,
      defaultValue: value,
    };
    return (
      <label key={k}>
        {label}
        {!required && <small> ixtiyoriy</small>}
        {relations[k] ? (
          <select {...common}>
            <option value="">Tanlang</option>
            {d[relations[k]]
              .filter((x) => !x.archived || x.id === value)
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                  {k === "class_id"
                    ? " · " + detail(d, "classes", x)
                    : k === "student_id"
                      ? " · " + detail(d, "students", x)
                      : ""}
                </option>
              ))}
          </select>
        ) : opts ? (
          <select {...common} defaultValue={value || opts[0]}>
            {opts.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        ) : type === "textarea" ? (
          <textarea
            {...common}
            rows={3}
            maxLength={k === "note" ? 4000 : 3000}
          />
        ) : (
          <input
            {...common}
            type={type}
            placeholder={placeholder}
            minLength={type === "password" ? 12 : undefined}
            maxLength={type === "password" ? 72 : k === "full_name" ? 220 : 200}
            autoComplete={type === "password" ? "new-password" : "off"}
          />
        )}
      </label>
    );
  }
  async function submit(f: FormData, op = task?.kind) {
    if (busy || !op) return;
    setBusy(true);
    setBad("");
    setErr("");
    f.set("op", op);
    f.set("table", s);
    if (r.id && !f.has("id")) f.set("id", r.id);
    for (const [k, v] of Object.entries(task?.values || {})) f.set(k, v);
    try {
      await post(f);
      setTask(null);
      refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Amal bajarilmadi.");
      if (e instanceof ApiError) {
        setBad(e.field || "");
        if (e.field)
          document
            .querySelector<HTMLElement>('dialog [name="' + e.field + '"]')
            ?.focus();
      }
    } finally {
      setBusy(false);
    }
  }
  const form =
    task?.kind === "save" ||
    task?.kind === "createUser" ||
    task?.kind === "reset";
  return (
    <>
      <div className="hero compact">
        <div>
          <span className="eyebrow">
            <i />
            Administrator
          </span>
          <h1>Boshqaruv paneli</h1>
        </div>
      </div>
      <div className="adminLayout">
        <nav aria-label="Boshqaruv bo‘limlari" className="side">
          {(Object.keys(sections) as Section[]).map((k) => {
            const I = icons[k];
            return (
              <button
                key={k}
                aria-current={s === k ? "page" : undefined}
                onClick={() => change({ tab: k, q: "", filter: "", page: "" })}
              >
                <I size={18} />
                {sections[k]}
              </button>
            );
          })}
        </nav>
        <section className="adminBody panel">
          <div className="split">
            <h2>
              {sections[s]} <small>{records.length}</small>
            </h2>
            {s !== "audit" && (
              <button
                className="primary"
                onClick={() =>
                  act(
                    blank,
                    s === "accounts" ? "createUser" : "save",
                    singular[s] + " qo‘shish",
                  )
                }
              >
                <Plus size={17} />
                Qo‘shish
              </button>
            )}
          </div>
          <div className="tools">
            <label className="inputIcon search">
              <Search />
              <input
                aria-label="Qidirish"
                placeholder="Qidirish"
                value={search}
                onChange={(e) => change({ q: e.target.value, page: "" })}
              />
            </label>
            {s !== "audit" && (
              <select
                aria-label="Holat filtri"
                value={filter}
                onChange={(e) => change({ filter: e.target.value, page: "" })}
              >
                <option value="all">Barcha holatlar</option>
                <option value="active">
                  {s === "achievements" ? "E’lon qilingan" : "Faol"}
                </option>
                <option value="archive">
                  {s === "accounts"
                    ? "Faolsiz"
                    : s === "achievements"
                      ? "Qoralama"
                      : "Arxivda"}
                </option>
              </select>
            )}
          </div>
          <div className="rows">
            {records.slice((page - 1) * 20, page * 20).map((x) => (
              <article className="adminRow" key={x.id}>
                <div>
                  <b>
                    {x.name ||
                      x.login ||
                      (auditNames[x.entity || ""] || x.entity) +
                        " · " +
                        verbs[x.action || ""]}
                  </b>
                  <small>{detail(d, s, x)}</small>
                  {(x.archived || s === "achievements" || s === "accounts") && (
                    <span className="status">
                      {s === "achievements"
                        ? x.published
                          ? "E’lon qilingan"
                          : "Qoralama"
                        : s === "accounts"
                          ? x.active
                            ? "Faol"
                            : "Faolsiz"
                          : "Arxivda"}
                    </span>
                  )}
                </div>
                <div className="rowActions">
                  {s !== "accounts" && s !== "audit" && (
                    <button
                      className="mini"
                      aria-label="Tahrirlash"
                      title="Tahrirlash"
                      onClick={() =>
                        act(x, "save", singular[s] + "ni tahrirlash")
                      }
                    >
                      <Pencil />
                    </button>
                  )}
                  {["schools", "years", "classes", "students"].includes(s) && (
                    <button
                      className="mini"
                      aria-label={
                        x.archived ? "Arxivdan chiqarish" : "Arxivlash"
                      }
                      title={x.archived ? "Arxivdan chiqarish" : "Arxivlash"}
                      onClick={() =>
                        act(
                          x,
                          "archive",
                          x.archived
                            ? "Arxivdan chiqarilsinmi?"
                            : "Arxivlansinmi?",
                          { archived: String(!x.archived) },
                        )
                      }
                    >
                      {x.archived ? <RotateCcw /> : <Archive />}
                    </button>
                  )}
                  {s === "achievements" && (
                    <>
                      <button
                        className="mini"
                        aria-label="Oldindan ko‘rish"
                        title="Oldindan ko‘rish"
                        onClick={() => act(x, "preview", "Oldindan ko‘rish")}
                      >
                        <Eye />
                      </button>
                      <button
                        className="secondary"
                        onClick={() =>
                          act(
                            x,
                            "publish",
                            x.published
                              ? "E’londan olinsinmi?"
                              : "Yutuq e’lon qilinsinmi?",
                            { published: String(!x.published) },
                          )
                        }
                      >
                        {x.published ? "E’londan olish" : "E’lon qilish"}
                      </button>
                    </>
                  )}
                  {s === "accounts" && x.role === "viewer" && (
                    <>
                      <button
                        className="secondary"
                        onClick={() => act(x, "access", "Kirish ruxsatlari")}
                      >
                        <ShieldCheck size={16} />
                        Ruxsatlar
                      </button>
                      <button
                        className="mini"
                        aria-label="Parolni tiklash"
                        title="Parolni tiklash"
                        onClick={() =>
                          act(x, "reset", "Vaqtinchalik parol berish")
                        }
                      >
                        <KeyRound />
                      </button>
                      <button
                        className="mini"
                        aria-label={
                          x.active ? "Faolsizlantirish" : "Faollashtirish"
                        }
                        title={x.active ? "Faolsizlantirish" : "Faollashtirish"}
                        onClick={() =>
                          act(
                            x,
                            "toggle",
                            x.active
                              ? "Hisob faolsizlantirilsinmi?"
                              : "Hisob faollashtirilsinmi?",
                            { active: String(!x.active) },
                          )
                        }
                      >
                        <AlertCircle />
                      </button>
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>
          {!records.length && (
            <Empty
              text={
                search
                  ? "Qidiruv bo‘yicha natija yo‘q."
                  : "Bu bo‘limda hozircha yozuvlar yo‘q."
              }
            />
          )}
          {pages > 1 && (
            <div className="pager">
              <button
                disabled={page === 1}
                onClick={() => change({ page: String(page - 1) })}
              >
                Oldingi
              </button>
              {page} / {pages}
              <button
                disabled={page === pages}
                onClick={() => change({ page: String(page + 1) })}
              >
                Keyingi
              </button>
            </div>
          )}
        </section>
      </div>
      {task && (
        <Dialog title={task.title} close={close}>
          {task.kind === "preview" ? (
            <Award a={r} cert={!!cert} />
          ) : task.kind === "access" ? (
            <>
              <p>
                <b>{r.login}</b> uchun ruxsat berilgan joylar
              </p>
              <div className="grantList">
                {d.permissions
                  .filter((x) => x.user_id === r.id)
                  .map((g) => (
                    <div className="split" key={g.id}>
                      <span>
                        {g.school_id
                          ? d.schools.find((x) => x.id === g.school_id)?.name +
                            " · butun maktab"
                          : d.classes.find((x) => x.id === g.class_id)?.name +
                            " · " +
                            detail(
                              d,
                              "classes",
                              d.classes.find((x) => x.id === g.class_id) ||
                                blank,
                            )}
                      </span>
                      <button
                        className="danger"
                        onClick={() =>
                          act(g, "revoke", "Kirish ruxsati bekor qilinsinmi?")
                        }
                      >
                        Bekor qilish
                      </button>
                    </div>
                  ))}
                {!d.permissions.some((x) => x.user_id === r.id) && (
                  <p>Hozircha ruxsat berilmagan.</p>
                )}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void submit(new FormData(e.currentTarget), "access");
                }}
              >
                <input type="hidden" name="user_id" value={r.id} />
                <label>
                  Ruxsat turi
                  <select
                    name="scope"
                    value={scope}
                    onChange={(e) => setScope(e.target.value)}
                  >
                    <option value="school">Butun maktab</option>
                    <option value="class">Alohida sinf</option>
                  </select>
                </label>
                {field(scope === "school" ? "school_id" : "class_id")}
                {err && <ErrorBox text={err} />}
                <button className="primary" disabled={busy}>
                  Ruxsat berish
                </button>
              </form>
            </>
          ) : form ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submit(new FormData(e.currentTarget));
              }}
            >
              {task.kind === "createUser" && field("login")}
              {(task.kind === "createUser" || task.kind === "reset") &&
                field("password", "password", true, "Kamida 12 belgi")}
              {task.kind === "save" && (
                <>
                  {field(
                    "name",
                    "text",
                    true,
                    s === "classes"
                      ? "7-A"
                      : s === "years"
                        ? "2026/2027"
                        : undefined,
                  )}
                  {s === "classes" && (
                    <>
                      {field("school_id")}
                      {field("year_id")}
                    </>
                  )}
                  {s === "students" && (
                    <>
                      {field("class_id")}
                      {field("full_name")}
                      {field("birthday", "date", false)}
                      {field("note", "textarea", false)}
                    </>
                  )}
                  {s === "achievements" && (
                    <>
                      {field("student_id")}
                      <div className="two">
                        {field("category")}
                        {field("level")}
                      </div>
                      {field("result")}
                      {field("day", "date")}
                      {field("description", "textarea", false)}
                      <label>
                        Sertifikat{" "}
                        <small>PDF, JPG, PNG, WebP · 3 MB gacha</small>
                        <input
                          type="file"
                          name="file"
                          accept="application/pdf,image/jpeg,image/png,image/webp"
                          aria-invalid={bad === "file"}
                        />
                      </label>
                      {cert && (
                        <small>
                          Biriktirilgan fayl mavjud. Yangi fayl tanlansa, u
                          almashtiriladi.
                        </small>
                      )}
                      <label className="check">
                        <input
                          type="checkbox"
                          name="visible"
                          defaultChecked={!!cert?.visible}
                        />
                        {labels.visible}
                      </label>
                      <label className="check">
                        <input
                          type="checkbox"
                          name="published"
                          defaultChecked={!!r.published}
                        />
                        E’lon qilish
                      </label>
                      <button
                        type="button"
                        className="secondary"
                        onClick={(e) => {
                          const f = new FormData(e.currentTarget.form!);
                          setPreview({
                            ...Object.fromEntries(f),
                            id: "",
                            published: f.has("published"),
                          } as Row);
                        }}
                      >
                        <Eye size={15} />
                        Oldindan ko‘rish
                      </button>
                      {preview && <Award a={preview} />}
                    </>
                  )}
                </>
              )}
              {err && <ErrorBox text={err} />}
              <div className="actions">
                <button
                  type="button"
                  className="secondary"
                  onClick={close}
                  disabled={busy}
                >
                  Bekor qilish
                </button>
                <button className="primary" disabled={busy}>
                  {busy ? "Saqlanmoqda…" : "Saqlash"}
                </button>
              </div>
            </form>
          ) : (
            <>
              <p>
                {r.name || r.login || "Tanlangan ruxsat"}
                {task.kind === "revoke" || task.kind === "toggle"
                  ? " uchun o‘zgarish keyingi so‘rovdan kuchga kiradi."
                  : " uchun amalni tasdiqlang."}
              </p>
              {err && <ErrorBox text={err} />}
              <div className="actions">
                <button className="secondary" disabled={busy} onClick={close}>
                  Orqaga
                </button>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => submit(new FormData())}
                >
                  Tasdiqlash
                </button>
              </div>
            </>
          )}
        </Dialog>
      )}
    </>
  );
}
