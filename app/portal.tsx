"use client";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Building2,
  CalendarDays,
  ChevronRight,
  GraduationCap,
  LogOut,
  Medal,
  Search,
  Settings2,
  ShieldCheck,
  Trophy,
  FileBadge,
  ArrowDownAZ,
  ArrowUpAZ,
  LoaderCircle,
} from "lucide-react";
import { type Store, type Row, formatDate, forbidden } from "@/lib/model";
import {
  api,
  ApiError,
  Brand,
  Dialog,
  Empty,
  ErrorBox,
  Login,
  post,
} from "./ui";
import Admin from "./admin";
export type Nav = (path: string, params?: URLSearchParams) => void;
export default function Portal({ initialLogin }: { initialLogin: boolean }) {
  const [href, setHref] = useState(""),
    [data, setData] = useState<Store | null>(null),
    [account, setAccount] = useState<Row | null>(null),
    [login, setLogin] = useState(initialLogin),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [epoch, setEpoch] = useState(0);
  const [exit, setExit] = useState(false);
  useEffect(() => {
    const sync = () => setHref(location.pathname + location.search);
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  const nav: Nav = useCallback((path, params) => {
    const target = path + (params?.size ? "?" + params : "");
    history.pushState(null, "", target);
    setHref(target);
    window.scrollTo(0, 0);
  }, []);
  const url = new URL(href || "/", "https://portal.invalid"),
    p = url.searchParams,
    isAdmin = url.pathname === "/admin";
  const target = [
    isAdmin ? "admin" : "portal",
    p.get("school") || "",
    p.get("class") || "",
    p.get("student") || "",
  ].join("|");
  useEffect(() => {
    if (!href || login) return;
    const ctrl = new AbortController();
    let active = true;
    const [mode, school, klass, student] = target.split("|");
    const query = new URLSearchParams({ mode });
    for (const [key, val] of Object.entries({ school, class: klass, student }))
      if (val) query.set(key, val);
    const load = async (quiet = false) => {
      if (!quiet) setBusy(true);
      setError("");
      try {
        const j = await api("/api/portal?" + query, { signal: ctrl.signal });
        if (!active) return;
        setAccount(j.account);
        setData(j.data || null);
        if (location.pathname === "/" && !j.account.must_change) {
          history.replaceState(null, "", "/maktablar");
          setHref("/maktablar");
        }
      } catch (e) {
        if (!active) return;
        setData(null);
        if (e instanceof ApiError && e.status === 401) {
          setLogin(true);
          setAccount(null);
        } else setError(e instanceof Error ? e.message : "Ulanishda xato.");
      } finally {
        if (active) setBusy(false);
      }
    };
    void load();
    const refresh = () => {
      if (document.visibilityState === "visible") void load(true);
    };
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      ctrl.abort();
      window.removeEventListener("focus", refresh);
    };
  }, [target, login, epoch, !!href]); // eslint-disable-line react-hooks/exhaustive-deps
  const refreshed = () => setEpoch((n) => n + 1);
  function entered() {
    setLogin(false);
    nav("/maktablar");
    refreshed();
  }
  async function logout() {
    const f = new FormData();
    f.set("op", "logout");
    try {
      await post(f);
      setExit(false);
      setAccount(null);
      setData(null);
      setLogin(true);
      setError("");
      nav("/");
    } catch {
      setError("Tizimdan chiqib bo‘lmadi. Qayta urining.");
    }
  }
  if (login || account?.must_change)
    return (
      <Login
        key={account?.must_change ? "change" : "login"}
        change={!!account?.must_change}
        done={entered}
      />
    );
  return (
    <div className="shell">
      <header className="mast">
        <Brand />
        <div className="headBtns">
          {account?.role === "admin" && (
            <button
              className="secondary"
              onClick={() => nav(isAdmin ? "/maktablar" : "/admin")}
            >
              {isAdmin ? <Building2 size={17} /> : <Settings2 size={17} />}{" "}
              {isAdmin ? "Maktablar" : "Boshqaruv"}
            </button>
          )}
          <button
            className="icon"
            aria-label="Tizimdan chiqish"
            onClick={() => setExit(true)}
          >
            <LogOut size={18} />
          </button>
        </div>
      </header>
      <main className="main">
        {error ? (
          <div className="panel">
            <ErrorBox text={error} />
            <button
              className="secondary"
              onClick={() => {
                nav("/maktablar");
                refreshed();
              }}
            >
              Maktablarga qaytish
            </button>
          </div>
        ) : !data || busy ? (
          <div className="empty" role="status">
            <LoaderCircle className="spin" />
            Yuklanmoqda…
          </div>
        ) : isAdmin && account?.role === "admin" ? (
          <Admin data={data} query={p} nav={nav} refresh={refreshed} />
        ) : p.get("holat") === "ruxsat" ? (
          <div className="panel">
            <ErrorBox text={forbidden} />
            <button className="secondary" onClick={() => nav("/maktablar")}>
              Maktablarga qaytish
            </button>
          </div>
        ) : (
          <Browse data={data} account={account!} p={p} nav={nav} />
        )}
      </main>
      {exit && (
        <Dialog title="Tizimdan chiqasizmi?" close={() => setExit(false)}>
          <p>Portalga qaytish uchun login va parol kerak bo‘ladi.</p>
          <div className="actions">
            <button className="secondary" onClick={() => setExit(false)}>
              Qolish
            </button>
            <button className="primary" onClick={logout}>
              Chiqish
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
function Browse({
  data: d,
  account,
  p,
  nav,
}: {
  data: Store;
  account: Row;
  p: URLSearchParams;
  nav: Nav;
}) {
  const school = d.schools.find((x) => x.id === p.get("school")),
    klass = d.classes.find((x) => x.id === p.get("class")),
    pupil = d.students.find((x) => x.id === p.get("student"));
  const q = p.get("q") || "",
    sort = p.get("sort") || "asc",
    years = d.years
      .filter((y) =>
        d.classes.some((c) => c.school_id === school?.id && c.year_id === y.id),
      )
      .sort((a, b) => String(b.name).localeCompare(String(a.name)));
  const year = p.get("year") || years[0]?.id;
  function move(values: Record<string, string | null>) {
    const next = new URLSearchParams(p);
    for (const [k, v] of Object.entries(values)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    nav("/maktablar", next);
  }
  const home = () => nav("/maktablar"),
    toSchool = () =>
      move({ class: null, student: null, q: null, page: null, sort: null }),
    toClass = () => move({ student: null });
  const students = d.students
    .filter(
      (s) =>
        s.class_id === klass?.id &&
        (s.name || "")
          .toLocaleLowerCase("uz")
          .includes(q.toLocaleLowerCase("uz")),
    )
    .sort(
      (a, b) =>
        (a.name || "").localeCompare(b.name || "", "uz") *
        (sort === "asc" ? 1 : -1),
    );
  const pages = Math.max(1, Math.ceil(students.length / 12)),
    page = Math.max(1, Math.min(pages, Number(p.get("page")) || 1));
  const awards = d.achievements
    .filter((a) => a.student_id === pupil?.id)
    .sort((a, b) => String(b.day).localeCompare(String(a.day)));
  const profile = d.profiles?.find((x) => x.id === pupil?.id),
    classes = d.classes
      .filter((c) => c.school_id === school?.id && c.year_id === year)
      .sort((a, b) =>
        (a.name || "").localeCompare(b.name || "", "uz", { numeric: true }),
      );
  if (
    (pupil && pupil.class_id !== klass?.id) ||
    (klass && klass.school_id !== school?.id)
  )
    return <ErrorBox text={forbidden} />;
  return (
    <>
      <nav className="crumb" aria-label="Sahifa yo‘li">
        <button onClick={home}>
          <Building2 size={15} />
          Maktablar
        </button>
        {school && (
          <>
            <ChevronRight />
            <button onClick={toSchool}>{school.name}</button>
          </>
        )}
        {klass && (
          <>
            <ChevronRight />
            <button onClick={toClass}>{klass.name}</button>
          </>
        )}
        {pupil && (
          <>
            <ChevronRight />
            <span>{pupil.name}</span>
          </>
        )}
      </nav>
      {school && (
        <button
          className="back"
          onClick={pupil ? toClass : klass ? toSchool : home}
        >
          <ArrowLeft size={16} />
          Orqaga
        </button>
      )}
      <div className={"hero " + (!school ? "illustrated" : "")}>
        <div>
          <span className="eyebrow">
            <i />
            {pupil
              ? "O‘quvchi sahifasi"
              : klass
                ? "Sinf ro‘yxati"
                : school
                  ? "Maktab sahifasi"
                  : "Yutuqlar portali"}
          </span>
          <h1>{pupil?.name || klass?.name || school?.name || "Maktablar"}</h1>
          <p>
            {pupil
              ? "O‘quvchining yutuqlari va sertifikatlari."
              : klass
                ? "O‘quvchini tanlab, uning yutuqlarini ko‘ring."
                : school
                  ? "O‘quv yili va sinfni tanlang."
                  : "O‘quvchilar yutuqlarini ko‘rish uchun maktabni tanlang."}
          </p>
        </div>
      </div>
      {!school ? (
        <>
          <div className="stats">
            {[
              [Building2, d.schools.length, "Maktab"],
              [GraduationCap, d.classes.length, "Sinf"],
              [
                Trophy,
                d.achievements.filter((x) => x.published).length,
                "E’lon qilingan yutuq",
              ],
            ].map(([Icon, n, l]) => {
              const I = Icon as typeof Trophy;
              return (
                <div key={String(l)}>
                  <I />
                  <strong>{String(n)}</strong>
                  <span>{String(l)}</span>
                </div>
              );
            })}
          </div>
          <h2>Maktablar ro‘yxati</h2>
          <div className="cards">
            {d.schools.map((s) => (
              <button
                className="schoolCard"
                key={s.id}
                onClick={() => move({ school: s.id })}
              >
                <span className="tile">
                  <Building2 />
                </span>
                <strong>{s.name}</strong>
                <small>
                  {d.classes.filter((c) => c.school_id === s.id).length} ta sinf
                </small>
                <span className="cardLink">
                  Sinflarni ko‘rish <ChevronRight size={16} />
                </span>
              </button>
            ))}
          </div>
          {!d.schools.length && (
            <Empty
              text={
                account.role === "admin"
                  ? "Hozircha maktab yo‘q. Boshqaruv bo‘limida maktab qo‘shing."
                  : forbidden
              }
            />
          )}
        </>
      ) : !klass ? (
        <>
          <div className="split">
            <h2>Sinflar</h2>
            {years.length > 0 && (
              <label className="inline">
                <CalendarDays size={17} />
                <select
                  aria-label="O‘quv yili"
                  value={year}
                  onChange={(e) => move({ year: e.target.value })}
                >
                  {years.map((y) => (
                    <option key={y.id} value={y.id}>
                      {y.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <div className="cards">
            {classes.map((c) => (
              <button
                className="schoolCard"
                key={c.id}
                onClick={() => move({ class: c.id })}
              >
                <span className="tile mint">
                  <BookOpen />
                </span>
                <strong className="className">{c.name}</strong>
                <small>
                  {d.students.filter((s) => s.class_id === c.id).length} nafar
                  o‘quvchi
                </small>
              </button>
            ))}
          </div>
          {!classes.length && <Empty text="Bu o‘quv yilida sinflar yo‘q." />}
        </>
      ) : !pupil ? (
        <>
          <div className="split">
            <h2>O‘quvchilar</h2>
            <button
              className="secondary"
              onClick={() =>
                move({ sort: sort === "asc" ? "desc" : "asc", page: null })
              }
            >
              {sort === "asc" ? <ArrowDownAZ /> : <ArrowUpAZ />}
              {sort === "asc" ? "A–Z" : "Z–A"}
            </button>
          </div>
          <label className="inputIcon search">
            <Search />
            <input
              aria-label="Ism bo‘yicha qidirish"
              placeholder="Ism bo‘yicha qidirish"
              value={q}
              onChange={(e) => move({ q: e.target.value, page: null })}
            />
          </label>
          <div className="rows">
            {students.slice((page - 1) * 12, page * 12).map((s) => (
              <button
                className="listrow"
                key={s.id}
                onClick={() => move({ student: s.id })}
              >
                <span className="avatar">{s.name?.slice(0, 1)}</span>
                <b>{s.name}</b>
                <ChevronRight />
              </button>
            ))}
          </div>
          {!students.length && (
            <Empty
              text={
                q
                  ? "Bu ism bo‘yicha o‘quvchi topilmadi."
                  : "Bu sinfga hali o‘quvchi qo‘shilmagan."
              }
            />
          )}
          <div className="pager">
            <button
              disabled={page <= 1}
              onClick={() => move({ page: String(page - 1) })}
            >
              Oldingi
            </button>
            <span>
              {page} / {pages}
            </span>
            <button
              disabled={page >= pages}
              onClick={() => move({ page: String(page + 1) })}
            >
              Keyingi
            </button>
          </div>
        </>
      ) : (
        <>
          {profile && (
            <section className="profile panel">
              <h2>
                <ShieldCheck /> Shaxsiy ma’lumotlar
              </h2>
              <dl>
                {[
                  ["To‘liq F.I.Sh.", profile.full_name],
                  ["Tug‘ilgan sana", formatDate(profile.birthday)],
                  ["Ichki izoh", profile.note || "—"],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          <h2>
            Yutuqlar <small>{awards.length}</small>
          </h2>
          <div className="awardList">
            {awards.map((a) => (
              <Award
                key={a.id}
                a={a}
                cert={d.certificates.some((c) => c.id === a.id)}
              />
            ))}
          </div>
          {!awards.length && (
            <Empty text="Hozircha ko‘rinadigan yutuqlar yo‘q." />
          )}
        </>
      )}
    </>
  );
}
export function Award({ a, cert = false }: { a: Row; cert?: boolean }) {
  const [err, setErr] = useState("");
  return (
    <article className="award panel">
      <span className="tile mint">
        <Medal />
      </span>
      <div>
        <div className="tags">
          <span>{a.level}</span>
          <small>{a.category}</small>
          {!a.published && <small>Qoralama</small>}
        </div>
        <h3>{a.name}</h3>
        <b className="result">{a.result}</b>
        <p>{a.description}</p>
        <small>
          <CalendarDays size={14} />
          {formatDate(a.day)}
        </small>
        {cert && (
          <button
            className="secondary"
            onClick={async () => {
              try {
                const j = await api("/api/portal?mode=cert&id=" + a.id);
                window.location.assign(j.url);
              } catch (e) {
                setErr(e instanceof Error ? e.message : "Fayl ochilmadi.");
              }
            }}
          >
            <FileBadge size={16} />
            Sertifikatni ko‘rish
          </button>
        )}
        {err && <ErrorBox text={err} />}
      </div>
    </article>
  );
}
