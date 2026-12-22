"use client";
import {
  useEffect,
  useRef,
  useState,
  useMemo,
  type ReactNode,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  House,
  Blocks,
  Crown,
  BookOpen,
  Users,
  ChartNoAxesCombined,
  Settings,
  PanelLeftOpen,
  PanelLeftClose,
  LifeBuoy,
  ChevronsUpDown,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Bell,
  ChevronRight,
  ChevronLeft,
  Wallet,
  ArrowRight,
  Plus,
  Menu,
  X,
  Activity,
  Layers,
  ChartSpline,
  LockKeyhole,
  Mail,
  Search,
  Check,
  Download,
  BriefcaseBusiness,
  BookOpenCheck,
  Contact,
  PanelsTopLeft,
  CodeXml,
  LayoutGrid,
  CheckCheck,
  GraduationCap,
  ShieldCheck,
  ExternalLink,
} from "lucide-react";
import {
  apiSource,
  products,
  displayName,
  series,
  sum,
  fmt,
  rupees,
  pct,
  dateLabel,
  type AdminSource,
  type DashboardData,
  type Product,
  type Batch,
  type Student,
  type Metric,
} from "./dashboard-data";
import { Kpis, Chart } from "./charts";
import "./dashboard.css";

const pages = [
  ["Home", House],
  ["Products", Blocks],
  ["Membership", Crown],
  ["Learners", BookOpen],
  ["Users", Users],
  ["Analytics", ChartNoAxesCombined],
  ["Settings", Settings],
] as const;
export type Page = (typeof pages)[number][0];
type View = "Overview" | "Active users" | "Views" | "Sign-ups" | "Enrolments";
const productIcons = [BookOpenCheck, BriefcaseBusiness, Contact, PanelsTopLeft, CodeXml];
const descriptions = [
  "Manage course content, lessons and assessments.",
  "Track student participation and job readiness across batches.",
  "Follow up with prospects and manage admissions.",
  "Manage website pages and published content.",
  "Discuss a custom platform or integration for your team.",
];
const defaultSource = apiSource();
const periods = [7, 15, 30, 90, 365];
const ranges = periods.map((id) => ({
  id,
  label: id === 365 ? "12M" : id + "D",
  long: id === 365 ? "Last 12 months" : "Last " + id + " days",
}));

function RangeControl({
  value,
  onChange,
}: {
  value: number;
  onChange: (range: number) => void;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const index = ranges.findIndex((r) => r.id === value);
  const onKeyDown = (event: ReactKeyboardEvent) => {
    let next = index;
    if (event.key === "ArrowRight" || event.key === "ArrowDown")
      next = (index + 1) % ranges.length;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp")
      next = (index - 1 + ranges.length) % ranges.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = ranges.length - 1;
    else return;
    event.preventDefault();
    onChange(ranges[next].id);
    refs.current[next]?.focus();
  };
  return (
    <div
      role="radiogroup"
      aria-label="Date range"
      onKeyDown={onKeyDown}
      className="range"
    >
      <span
        aria-hidden="true"
        className="range-knob"
        style={{ transform: `translateX(${index * 100}%)` }}
      />
      {ranges.map((r, i) => (
        <button
          key={r.id}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={r.id === value}
          aria-label={r.long}
          tabIndex={r.id === value ? 0 : -1}
          onClick={() => onChange(r.id)}
        >
          {r.label}
        </button>
      ))}
    </div>
  );
}

export interface AppDashboardShellProps {
  source?: AdminSource;
  initialPage?: Page;
  onNavigate?: (page: Page) => void;
  onOpenRoute?: (route: string) => void;
  onSignOut?: () => void;
  className?: string;
}

export function AppDashboardShell({
  source = defaultSource,
  initialPage = "Home",
  onNavigate,
  onOpenRoute,
  onSignOut,
  className = "",
}: AppDashboardShellProps) {
  const [attempt, retry] = useState(0);
  const [result, setResult] = useState<{
    source: AdminSource;
    data?: DashboardData;
    error?: string;
  }>();
  useEffect(() => {
    let current = true;
    source
      .load()
      .then((data) => {
        if (current) setResult({ source, data });
      })
      .catch(() => {
        if (current)
          setResult({
            source,
            error: "Couldn’t load the admin dashboard. Check your sign-in and connection.",
          });
      });
    return () => {
      current = false;
    };
  }, [source, attempt]);
  const loaded = result?.source === source ? result : undefined;
  return (
    <div className={"jr " + className}>
      {loaded?.data ? (
        <Workspace
          source={source}
          initial={loaded.data}
          initialPage={initialPage}
          onNavigate={onNavigate}
          onOpenRoute={onOpenRoute}
          onSignOut={onSignOut}
        />
      ) : (
        <div className="loading" role="status">
          {loaded?.error || "Loading dashboard…"}
          {loaded?.error && (
            <button
              className="btn"
              onClick={() => {
                setResult(undefined);
                retry((n) => n + 1);
              }}
            >
              Try again
            </button>
          )}
        </div>
      )}
    </div>
  );
}
export default AppDashboardShell;

function WorkspaceMark() {
  return (
    <span className="mark" aria-hidden="true">
      <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
        <path
          d="M3 4.5h6v8a3 3 0 0 1-6 0M12.5 15.5v-11h2a3.1 3.1 0 1 1 0 6.2h-2l4.4 4.8"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className={title === "Menu" ? "drawer" : ""}
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialoginner">
        <div className="between">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

function BatchSlider({
  batches,
  value,
  select,
}: {
  batches: Batch[];
  value: string;
  select: (id: string) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const options = [{ id: "", name: "All batches" }, ...batches];
  const index = options.findIndex((b) => b.id === value);
  useEffect(() => {
    const el = list.current,
      active = el?.children[index] as HTMLElement;
    if (el && active)
      el.scrollLeft = active.offsetLeft - el.clientWidth / 2 + active.offsetWidth / 2;
  }, [index]);
  return (
    <div className="batchslider row">
      <button
        className="step"
        aria-label="Previous batch"
        disabled={index <= 0}
        onClick={() => select(options[index - 1].id)}
      >
        <ChevronLeft />
      </button>
      <div ref={list} className="batchlist">
        {options.map((b) => (
          <button
            key={b.id}
            onClick={() => select(b.id)}
            aria-pressed={value === b.id}
            title={b.name}
          >
            {!b.id && <Layers size={16} />}
            {b.name}
          </button>
        ))}
      </div>
      <button
        className="step"
        aria-label="Next batch"
        disabled={index >= options.length - 1}
        onClick={() => select(options[index + 1].id)}
      >
        <ChevronRight />
      </button>
    </div>
  );
}

function Workspace({
  initial,
  source,
  initialPage = "Home",
  onNavigate,
  onOpenRoute,
  onSignOut,
}: {
  initial: DashboardData;
  source: AdminSource;
  initialPage?: Page;
  onNavigate?: AppDashboardShellProps["onNavigate"];
  onOpenRoute?: AppDashboardShellProps["onOpenRoute"];
  onSignOut?: AppDashboardShellProps["onSignOut"];
}) {
  const [data, setData] = useState(initial);
  const [page, setPage] = useState<Page>(initialPage);
  const [batch, setBatch] = useState("");
  const [view, setView] = useState<View>(
    initialPage === "Analytics" ? "Active users" : "Overview"
  );

  useEffect(() => {
    setPage(initialPage);
    setView(initialPage === "Analytics" ? "Active users" : "Overview");
  }, [initialPage]);

  const pref = "jobready:" + data.user.email + ":";
  function saved(key: string) {
    try {
      return localStorage.getItem(pref + key);
    } catch {
      return null;
    }
  }
  function save(key: string, val: string) {
    try {
      localStorage.setItem(pref + key, val);
    } catch {}
  }
  const [range, setRange] = useState(
    () => periods.find((n) => n === Number(saved("period"))) ?? 15
  );
  const [collapsed, setCollapsed] = useState(() => saved("rail") === "closed");
  const [theme, setTheme] = useState(() => saved("theme") || "auto");
  const [search, setSearch] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const [sort, setSort] = useState<{
    key: "name" | "count" | "enrolled" | "active" | "rate";
    dir: number;
  }>({ key: "name", dir: 1 });
  const [dense, setDense] = useState(() => saved("dense") === "yes");
  const [menu, setMenu] = useState("");
  const [modal, setModal] = useState<"add" | "contact" | null>(null);
  const [product, setProduct] = useState<Product>("Job Ready");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [pending, setPending] = useState(false);
  const [batchSaving, setBatchSaving] = useState(false);
  const [read, setRead] = useState(() => saved("read") === data.today);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All students");
  const [offset, setOffset] = useState(0);
  const [student, setStudent] = useState<Student | null>(null);
  const name = displayName(data.user);
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  const hasJob = data.purchases.includes("Job Ready");
  const hero = page === "Home" || page === "Analytics";
  const restricted = !hasJob && (hero || page === "Learners" || page === "Users");
  const history = useMemo(() => series(data, batch, range), [data, batch, range]);
  const rows = history.slice(range),
    past = history.slice(0, range);
  const today = useMemo(() => series(data, "", 1)[1], [data]);
  const selected = data.batches.find((b) => b.id === batch);
  const roster = useMemo(
    () => data.students.filter((s) => !batch || s.batchId === batch),
    [data, batch]
  );
  const groups = useMemo(
    () =>
      data.batches.map((b, i) => {
        const members = data.students.filter((s) => s.batchId === b.id);
        const active = members.filter((s) => s.lastActive === data.today).length;
        const enrolled = members.filter((s) => s.enrolled).length;
        return {
          ...b,
          i,
          count: members.length,
          active,
          enrolled,
          rate: pct(active, members.length),
        };
      }),
    [data]
  );
  const filtered = roster.filter(
    (s) =>
      (status === "All students" ||
        (status === "Active today"
          ? s.lastActive === data.today
          : status === "Enrolled"
            ? !!s.enrolled
            : !s.enrolled)) &&
      [s.name, s.email, s.id]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase())
  );
  const pageSize = 6;
  const matches = search.trim().toLowerCase();
  const foundBatches = groups
    .filter((b) => b.name.toLowerCase().includes(matches))
    .slice(0, 4);
  const foundStudents = matches
    ? data.students
        .filter((s) =>
          [s.name, s.email, s.id].join(" ").toLowerCase().includes(matches)
        )
        .slice(0, 5)
    : [];
  function searchFocus() {
    setMenu("search");
    window.requestAnimationFrame(() => searchRef.current?.focus());
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.key !== "/" ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        !hasJob ||
        modal ||
        student ||
        menu === "mobile"
      )
        return;
      if (
        (e.target as HTMLElement)?.closest(
          "input,textarea,select,[contenteditable=true]"
        )
      )
        return;
      e.preventDefault();
      searchFocus();
    }
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [modal, student, menu, hasJob]);
  const toggle = (k: string) => setMenu(menu === k ? "" : k);
  useEffect(() => {
    const outside = (e: Event) => {
      if (!(e.target as Element)?.closest(".menuarea, dialog")) setMenu("");
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu("");
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(""), 3500);
      return () => clearTimeout(t);
    }
  }, [toast]);
  function filter(id: string) {
    setBatch(id);
    setOffset(0);
    setQuery("");
    setStatus("All students");
  }
  function go(p: Page, id = "") {
    filter(id);
    setSearch("");
    setPage(p);
    setMenu("");
    setView(p === "Analytics" ? "Active users" : "Overview");
    onNavigate?.(p);
    window.scrollTo(0, 0);
  }
  function launch(kind: "add" | "contact", p: Product = "Job Ready") {
    setError("");
    setProduct(p);
    setModal(kind);
  }
  const add = (
    <button className="btn primary" onClick={() => launch("add")}>
      <Plus />
      Add batch
    </button>
  );
  const slider = (
    <BatchSlider batches={data.batches} value={batch} select={filter} />
  );
  const avatar = data.user.picture ? (
    <img
      className="avatar"
      referrerPolicy="no-referrer"
      src={data.user.picture}
      alt=""
    />
  ) : (
    <span className="avatar">{initials}</span>
  );
  const sorted = groups
    .filter((b) => !batch || b.id === batch)
    .sort((a, b) => {
      if (sort.key === "name")
        return sort.dir * a.name.localeCompare(b.name, "en", { numeric: true });
      return sort.dir * (a[sort.key] - b[sort.key]);
    });
  function heading(key: typeof sort.key, label: string) {
    const active = sort.key === key,
      Icon = !active
        ? ArrowUpDown
        : sort.dir === 1
          ? ArrowUp
          : ArrowDown;
    return (
      <th
        scope="col"
        aria-sort={
          active ? (sort.dir === 1 ? "ascending" : "descending") : "none"
        }
      >
        <button
          onClick={() =>
            setSort({ key, dir: active ? -sort.dir : key === "name" ? 1 : -1 })
          }
        >
          {label}
          <Icon size={12} />
        </button>
      </th>
    );
  }
  const batchTable = (home = false) => (
    <section className="panel batches">
      <div className="between sectionhead">
        <h2>
          {home ? "Batch overview" : "Batches"}{" "}
          <small className="count">{batch ? 1 : groups.length}</small>
        </h2>
        {home ? (
          <button className="link" onClick={() => go("Learners")}>
            View all batches <ArrowRight />
          </button>
        ) : (
          add
        )}
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {heading("name", "Batch name")}
              {heading("count", "Total students")}
              {heading("enrolled", "Enrolled")}
              {heading("active", "Active today")}
              {heading("rate", "Active rate")}
              <th aria-label="Open batch"></th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((b) => (
              <tr key={b.id} onClick={() => go("Users", b.id)}>
                <td>
                  <button
                    className="row"
                    onClick={(e) => {
                      e.stopPropagation();
                      go("Users", b.id);
                    }}
                  >
                    <span
                      className={
                        "tile " + ["blue", "violet", "orange", "green"][b.i % 4]
                      }
                    >
                      <Layers size={17} />
                    </span>
                    {b.name}
                  </button>
                </td>
                <td>{fmt(b.count)}</td>
                <td>{fmt(b.enrolled)}</td>
                <td>{fmt(b.active)}</td>
                <td>
                  <div className="row">
                    <div className="meter">
                      <div style={{ width: b.rate + "%" }} />
                    </div>
                    {b.rate}%
                  </div>
                </td>
                <td>
                  <ChevronRight size={17} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!groups.length && (
        <p className="empty">
          No batches yet. Add one in Learners to get started.
        </p>
      )}
    </section>
  );

  function exportCSV() {
    const csv = [
      [
        "Student ID",
        "Name",
        "Email",
        "Batch",
        "Signed up",
        "Enrolled",
        "Last active",
      ],
      ...filtered.map((s) => [
        s.id,
        s.name,
        s.email,
        data.batches.find((b) => b.id === s.batchId)?.name,
        s.signedUp,
        s.enrolled,
        s.lastActive,
      ]),
    ]
      .map((row) =>
        row
          .map(
            (v) =>
              '"' +
              (v || "")
                .replace(/^([\s]*[=+@\-\t\r])/, "'$1")
                .replace(/"/g, '""') +
              '"'
          )
          .join(",")
      )
      .join("\r\n");
    const url = URL.createObjectURL(
      new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" })
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "students-" + data.today + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const metricMap: Record<Metric, View> = {
    active: "Active users",
    signups: "Sign-ups",
    enrolments: "Enrolments",
    views: "Views",
  };
  const currentMetric: Metric =
    view === "Active users"
      ? "active"
      : view === "Views"
        ? "views"
        : view === "Enrolments"
          ? "enrolments"
          : "signups";
  const chart = (metric: Metric) => (
    <Chart key={metric + range + batch} rows={rows} past={past} metric={metric} />
  );
  const titles: Record<Page, string> = {
    Home: "Hello, " + name.split(" ")[0] + "!",
    Products: "Products",
    Membership: "Membership",
    Learners: "Learners",
    Users: "Users",
    Analytics: "Analytics",
    Settings: "Settings",
  };
  const subtitles: Record<Page, string> = {
    Home:
      (ranges.find((r) => r.id === range)?.long || "") +
      " · compared with the previous period",
    Products: "Monitor your Job Ready programme.",
    Membership: "Manage the products available to your workspace.",
    Learners: "Create batches and review student participation.",
    Users:
      fmt(roster.length) +
      " students " +
      (selected ? "in " + selected.name : "across " + data.batches.length + " batches"),
    Analytics: "Compare learning activity and acquisition over time.",
    Settings: "Your account and dashboard preferences.",
  };
  const nav = (drawer = false) => {
    const mini = !drawer && collapsed;
    const activity = pct(today.active, data.students.length);
    return (
      <>
        <div className="railhead">
          <button
            className="workspace row"
            title="Job Ready"
            aria-label="Job Ready workspace"
            onClick={() => go("Membership")}
          >
            <WorkspaceMark />
            {!mini && (
              <>
                <span className="identity">
                  <b>Job Ready</b>
                  <small>
                    {source.demo ? "Demo workspace" : "Admin workspace"}
                  </small>
                </span>
                <ChevronsUpDown size={14} />
              </>
            )}
          </button>
          {drawer && (
            <button
              className="icon"
              aria-label="Close"
              onClick={() => setMenu("")}
            >
              <X />
            </button>
          )}
        </div>
        <nav aria-label="Main">
          {pages.map(([p, Icon], i) => (
            <div key={p}>
              {i === 3 && <h2>{mini ? "" : "Workspace"}</h2>}
              <button
                aria-label={p}
                title={p}
                onClick={() => go(p)}
                aria-current={page === p ? "page" : undefined}
              >
                <Icon size={17} />
                {!mini && (
                  <>
                    <span>{p}</span>
                    {hasJob && (p === "Users" || p === "Learners") && (
                      <span className="badge">
                        {fmt(p === "Users" ? data.students.length : groups.length)}
                      </span>
                    )}
                  </>
                )}
              </button>
            </div>
          ))}
        </nav>
        <div className="railfoot">
          {!mini && hasJob && (
            <div className="quota">
              <div className="between">
                <span>Active today</span>
                <span className="mono">
                  {fmt(today.active)} / {fmt(data.students.length)}
                </span>
              </div>
              <div
                className="meter"
                role="meter"
                aria-label="Active students today"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={activity}
              >
                <div style={{ width: activity + "%" }} />
              </div>
              <small>{activity}% of students active</small>
            </div>
          )}
          <div className="account row">
            <button
              className="profile row"
              title={name}
              aria-label={"Account: " + name}
              onClick={() => go("Settings")}
            >
              {avatar}
              {!mini && (
                <span className="identity">
                  <b>{name}</b>
                  <small>{data.user.email}</small>
                </span>
              )}
            </button>
            {!mini && (
              <button
                className="icon"
                title="Help and support"
                aria-label="Help and support"
                onClick={() => {
                  setMenu("");
                  launch("contact");
                }}
              >
                <LifeBuoy />
              </button>
            )}
            {!drawer && (
              <button
                className="icon"
                title={mini ? "Expand sidebar" : "Collapse sidebar"}
                aria-label={mini ? "Expand sidebar" : "Collapse sidebar"}
                aria-expanded={!mini}
                onClick={() => {
                  setCollapsed(!mini);
                  save("rail", mini ? "open" : "closed");
                }}
              >
                {mini ? <PanelLeftOpen /> : <PanelLeftClose />}
              </button>
            )}
          </div>
        </div>
      </>
    );
  };
  const breakdown = () => {
    const ranked = groups
      .filter((b) => !batch || batch === b.id)
      .map((b) => {
        const days = series(data, b.id, range).slice(range);
        const value =
          sum(days, currentMetric) / (currentMetric === "active" ? range : 1);
        return { ...b, value };
      })
      .sort((a, b) => b.value - a.value);
    const total = ranked.reduce((acc, b) => acc + b.value, 0),
      max = ranked[0]?.value || 1;
    return (
      <section className="panel breakdown">
        <div className="between">
          <h2>
            {currentMetric === "active" ? "Avg. active" : view} by batch
          </h2>
          <small className="mono">{fmt(total)}</small>
        </div>
        <div className="ranked">
          {ranked.map((b, i) => (
            <button key={b.id} onClick={() => go("Users", b.id)}>
              <span className="between">
                <span>{b.name}</span>
                <span className="mono">
                  {fmt(b.value)} <small>{pct(b.value, total)}%</small>
                </span>
              </span>
              <span className="meter">
                <span
                  style={{
                    width: (b.value * 100) / max + "%",
                    opacity: Math.max(0.4, 1 - i * 0.14),
                  }}
                />
              </span>
            </button>
          ))}
          {!ranked.length && <p>No batches yet.</p>}
        </div>
      </section>
    );
  };

  const handleStudentBatchChange = async (
    targetStudent: Student,
    nextBatchName: string
  ) => {
    if (!source.updateStudentBatch) return;
    setBatchSaving(true);
    try {
      const updated = await source.updateStudentBatch(
        targetStudent.id,
        nextBatchName
      );
      setData(updated);
      const nextSelected =
        updated.students.find((s) => s.id === targetStudent.id) || null;
      setStudent(nextSelected);
      setToast("Batch updated to " + nextBatchName);
    } catch (err) {
      setToast(
        err instanceof Error ? err.message : "Could not update student batch."
      );
    } finally {
      setBatchSaving(false);
    }
  };

  return (
    <div
      className={[
        "shell",
        dense ? "compact" : "",
        collapsed ? "collapsed" : "",
        theme,
      ].join(" ")}
    >
      <aside className="rail" aria-label="Primary">
        {nav()}
      </aside>
      {menu === "mobile" && (
        <Modal title="Menu" close={() => setMenu("")}>
          <div className="mobilemenu">{nav(true)}</div>
        </Modal>
      )}
      <div className="body">
        <header>
          <button
            className="mobile icon menuarea"
            onClick={() => toggle("mobile")}
            aria-label="Open navigation"
          >
            <Menu />
          </button>
          <div className="crumb row" aria-label="Breadcrumb">
            <span>Job Ready</span>
            <i>/</i>
            <b>{page}</b>
          </div>
          <div className="row tools">
            <div
              className="balance row"
              aria-label={"Total credit " + rupees(data.creditPaise)}
            >
              <Wallet size={15} />
              <span>Total credit</span>
              <b>{rupees(data.creditPaise)}</b>
            </div>
            {hasJob && (
              <div
                className={
                  "menuarea finder " + (menu === "search" ? "show" : "")
                }
              >
                <button
                  className="icon findbutton"
                  aria-label="Open search"
                  onClick={searchFocus}
                >
                  <Search />
                </button>
                <label className="search row">
                  <Search size={15} />
                  <input
                    ref={searchRef}
                    type="search"
                    placeholder="Search students"
                    aria-label="Search students and batches"
                    value={search}
                    onFocus={() => setMenu("search")}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setMenu("search");
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        setSearch("");
                        setMenu("");
                        e.currentTarget.blur();
                      }
                      if (e.key === "Enter") {
                        if (foundBatches.length && matches)
                          go("Users", foundBatches[0].id);
                        else {
                          go("Users");
                          setQuery(search);
                        }
                        e.currentTarget.blur();
                      }
                    }}
                  />
                  <kbd>/</kbd>
                </label>
                {menu === "search" && (
                  <div className="pop results">
                    {foundBatches.map((b) => (
                      <button
                        key={b.id}
                        onClick={() => go("Users", b.id)}
                      >
                        <Layers />
                        {b.name}
                        <small>{fmt(b.count)}</small>
                      </button>
                    ))}
                    {foundStudents.map((s) => (
                      <button
                        key={s.id}
                        onClick={() => {
                          setStudent(s);
                          setMenu("");
                          setSearch("");
                        }}
                      >
                        <GraduationCap />
                        {s.name}
                        <small>{s.id.slice(0, 8)}</small>
                      </button>
                    ))}
                    {!foundBatches.length && !foundStudents.length && (
                      <p>No matches found.</p>
                    )}
                  </div>
                )}
              </div>
            )}
            <div className="menuarea">
              <button
                aria-label="Notifications"
                disabled={!hasJob}
                aria-expanded={menu === "bell"}
                className="icon bell"
                onClick={() => toggle("bell")}
              >
                <Bell />
                {hasJob && !read && <i />}
              </button>
              {menu === "bell" && (
                <div className="pop notes">
                  <div className="between">
                    <b>Notifications</b>
                    <button
                      className="link"
                      disabled={read}
                      onClick={() => {
                        setRead(true);
                        save("read", data.today);
                      }}
                    >
                      <CheckCheck />
                      {read ? "Read" : "Mark read"}
                    </button>
                  </div>
                  <p>{dateLabel(data.today, true)}</p>
                  <button onClick={() => go("Analytics")}>
                    {today.signups} sign-ups and {today.enrolments} enrolments
                    today <ArrowRight />
                  </button>
                  <button
                    onClick={() => {
                      go("Users");
                      setStatus("Active today");
                    }}
                  >
                    {fmt(today.active)} students active today <ArrowRight />
                  </button>
                </div>
              )}
            </div>
            {hasJob && (
              <button
                className="btn export"
                onClick={exportCSV}
                disabled={!filtered.length}
                title="Export students"
              >
                <Download />
                Export
              </button>
            )}
          </div>
        </header>
        <main>
          <div className="intro between">
            <div>
              <h1>{titles[page]}</h1>
              {!restricted && <p>{subtitles[page]}</p>}
            </div>
            {hero && !restricted && (
              <RangeControl
                value={range}
                onChange={(n) => {
                  setRange(n);
                  save("period", String(n));
                }}
              />
            )}
            {page === "Users" && !restricted && (
              <button
                className="btn small-export"
                disabled={!filtered.length}
                onClick={exportCSV}
              >
                <Download />
                Export CSV
              </button>
            )}
            {page === "Products" && (
              <button className="btn" onClick={() => go("Membership")}>
                <Crown />
                Membership
              </button>
            )}
          </div>
          {restricted && (
            <section className="panel details">
              <h2>
                <LockKeyhole />
                Job Ready is locked
              </h2>
              <p>
                An active Job Ready membership is needed to view students and
                learning data.
              </p>
              <button
                className="btn primary"
                onClick={() => go("Membership")}
              >
                View membership <ArrowRight />
              </button>
            </section>
          )}
          {hero && !restricted && (
            <>
              <Kpis
                rows={rows}
                past={past}
                open={(k) => setView(metricMap[k])}
              />
              <div className="filters between">
                {slider}
                <div className="modes row">
                  {(
                    [
                      "Overview",
                      "Active users",
                      ...(page === "Analytics" || view === "Views"
                        ? ["Views"]
                        : []),
                      ...(["Enrolments", "Sign-ups"].includes(view)
                        ? [view]
                        : []),
                    ] as View[]
                  ).map((v) => (
                    <button
                      key={v}
                      aria-pressed={v === view}
                      onClick={() => setView(v)}
                    >
                      {v === "Overview" ? (
                        <LayoutGrid size={15} />
                      ) : v === "Active users" ? (
                        <Activity size={16} />
                      ) : (
                        <ChartSpline size={16} />
                      )}
                      {v}
                    </button>
                  ))}
                </div>
              </div>
              <div className="chartgrid">
                {view === "Overview" ? (
                  <>
                    {chart("signups")}
                    {chart("enrolments")}
                  </>
                ) : (
                  <>
                    {chart(currentMetric)}
                    {breakdown()}
                  </>
                )}
              </div>
              {batchTable(true)}
            </>
          )}
          {page === "Learners" && !restricted && batchTable()}
          {page === "Products" && (
            <>
              <section className="panel details">
                <div className="between">
                  <div className="row">
                    <span className="tile blue">
                      <BriefcaseBusiness />
                    </span>
                    <h2>Job Ready</h2>
                  </div>
                  {hasJob ? (
                    <span className="good">
                      <Check />
                      Purchased
                    </span>
                  ) : (
                    <span className="locked">
                      <LockKeyhole />
                      Locked
                    </span>
                  )}
                </div>
                {hasJob ? (
                  <>
                    <div className="stats">
                      {[
                        [data.students.length, "Students"],
                        [
                          data.students.filter((s) => s.enrolled).length,
                          "Enrolled",
                        ],
                        [today.active, "Active today"],
                        [groups.length, "Batches"],
                      ].map(([v, label]) => (
                        <div key={label}>
                          <strong>{fmt(Number(v))}</strong>
                          <p>{label}</p>
                        </div>
                      ))}
                    </div>
                    <div className="row" style={{ flexWrap: "wrap" }}>
                      <button
                        className="btn primary"
                        onClick={() => go("Users")}
                      >
                        View students <ArrowRight />
                      </button>
                      {onOpenRoute && (
                        <>
                          <button
                            className="btn"
                            onClick={() => onOpenRoute("/admin/onboarding")}
                          >
                            Onboarding links
                          </button>
                          <button
                            className="btn"
                            onClick={() => onOpenRoute("/admin/jobs")}
                          >
                            Jobs manager
                          </button>
                          <button
                            className="btn"
                            onClick={() => onOpenRoute("/admin/announcements")}
                          >
                            Posters &amp; alerts
                          </button>
                        </>
                      )}
                    </div>
                  </>
                ) : (
                  <button
                    className="btn"
                    onClick={() => go("Membership")}
                  >
                    View membership <ArrowRight />
                  </button>
                )}
              </section>
              {hasJob && batchTable(true)}
            </>
          )}
          {page === "Membership" && (
            <div className="products">
              {products.map((p, i) => {
                const Icon = productIcons[i],
                  owns = data.purchases.includes(p),
                  url = data.productLinks?.[p];
                return (
                  <article className="panel details" key={p}>
                    <div className="between">
                      <span
                        className={
                          "tile " +
                          ["green", "blue", "orange", "violet", "blue"][i]
                        }
                      >
                        <Icon />
                      </span>
                      {owns ? (
                        <span className="good">
                          <Check />
                          Purchased
                        </span>
                      ) : (
                        <span className="locked">
                          <LockKeyhole />
                          Locked
                        </span>
                      )}
                    </div>
                    <div>
                      <h2>{p}</h2>
                      <p>{descriptions[i]}</p>
                    </div>
                    {owns && p === "Job Ready" ? (
                      <button
                        className="btn primary"
                        onClick={() => go("Products")}
                      >
                        Open Job Ready <ArrowRight />
                      </button>
                    ) : owns && url && /^\/(?![/\\])|^https:\/\//.test(url) ? (
                      <a className="btn primary" href={url}>
                        Open {p}
                        <ExternalLink />
                      </a>
                    ) : (
                      <button
                        className="btn"
                        onClick={() => launch("contact", p)}
                      >
                        <Mail />
                        Contact us
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          )}
          {page === "Users" && !restricted && (
            <>
              {slider}
              <section className="panel roster">
                <div className="between sectionhead">
                  <label className="search row">
                    <Search size={17} />
                    <input
                      aria-label="Search students"
                      placeholder="Search name, email or ID"
                      value={query}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        setOffset(0);
                      }}
                    />
                  </label>
                  <select
                    aria-label="Student status"
                    value={status}
                    onChange={(e) => {
                      setStatus(e.target.value);
                      setOffset(0);
                    }}
                  >
                    {[
                      "All students",
                      "Active today",
                      "Enrolled",
                      "Not enrolled",
                    ].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </div>
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Student</th>
                        <th>Batch</th>
                        <th>Signed up</th>
                        <th>Enrolment</th>
                        <th>Last active</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.slice(offset, offset + pageSize).map((s) => (
                        <tr key={s.id} onClick={() => setStudent(s)}>
                          <td>
                            <button onClick={() => setStudent(s)}>
                              {s.name}
                              <small>{s.email}</small>
                            </button>
                          </td>
                          <td>
                            {data.batches.find((b) => b.id === s.batchId)?.name}
                          </td>
                          <td>{dateLabel(s.signedUp, true)}</td>
                          <td>
                            {s.enrolled ? (
                              <span className="good">Enrolled</span>
                            ) : (
                              "Not enrolled"
                            )}
                          </td>
                          <td>
                            {s.lastActive === data.today
                              ? "Today"
                              : s.lastActive
                                ? dateLabel(s.lastActive, true)
                                : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!filtered.length && (
                  <p className="empty">
                    {roster.length
                      ? "No students match those filters."
                      : "No students in this batch yet."}
                  </p>
                )}
                <div className="between foot">
                  <small>
                    {filtered.length ? offset + 1 : 0}–
                    {Math.min(offset + pageSize, filtered.length)} of{" "}
                    {fmt(filtered.length)} students
                  </small>
                  <div className="row">
                    <button
                      className="step"
                      aria-label="Previous page"
                      disabled={!offset}
                      onClick={() => setOffset(offset - pageSize)}
                    >
                      <ChevronLeft />
                    </button>
                    <button
                      className="step"
                      aria-label="Next page"
                      disabled={offset + pageSize >= filtered.length}
                      onClick={() => setOffset(offset + pageSize)}
                    >
                      <ChevronRight />
                    </button>
                  </div>
                </div>
              </section>
            </>
          )}

          {page === "Settings" && (
            <div className="pair">
              <section className="panel details">
                <h2>
                  <ShieldCheck />
                  Admin account
                </h2>
                <div className="row">
                  {avatar}
                  <div>
                    <b>{name}</b>
                    <p>{data.user.email}</p>
                  </div>
                </div>
                <div className="between">
                  <span>Total credit</span>
                  <b>{rupees(data.creditPaise)}</b>
                </div>
                <div className="between" style={{ width: "100%", flexWrap: "wrap", gap: "10px" }}>
                  <button
                    className="link"
                    onClick={() => go("Membership")}
                  >
                    Manage membership <ArrowRight />
                  </button>
                  <div className="row">
                    {data.user.role === "super_admin" && onOpenRoute && (
                      <button
                        className="btn"
                        onClick={() => onOpenRoute("/admin/admins")}
                      >
                        Admins &amp; audit log
                      </button>
                    )}
                    {onSignOut && (
                      <button className="btn" onClick={onSignOut}>
                        Sign out
                      </button>
                    )}
                  </div>
                </div>
              </section>
              <section className="panel details">
                <h2>Display preferences</h2>
                <label className="between">
                  Appearance
                  <select
                    value={theme}
                    onChange={(e) => {
                      setTheme(e.target.value);
                      save("theme", e.target.value);
                    }}
                  >
                    <option value="auto">System</option>
                    <option value="light">Light</option>
                    <option value="dark">Dark</option>
                  </select>
                </label>
                <label className="between">
                  Dashboard period
                  <select
                    value={range}
                    onChange={(e) => {
                      setRange(+e.target.value);
                      save("period", e.target.value);
                    }}
                  >
                    {ranges.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.long}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="between">
                  Compact tables
                  <input
                    type="checkbox"
                    checked={dense}
                    onChange={(e) => {
                      setDense(e.target.checked);
                      save("dense", e.target.checked ? "yes" : "no");
                    }}
                  />
                </label>
                <small>Preferences are saved in this browser.</small>
              </section>
            </div>
          )}
        </main>
      </div>
      {student && (
        <Modal title="Student details" close={() => setStudent(null)}>
          <h2>
            <GraduationCap />
            {student.name}
          </h2>
          <p>{student.email}</p>
          <div className="between">
            <small>Student ID</small>
            <b className="mono">{student.id}</b>
          </div>
          <div className="between">
            <small>Batch</small>
            {source.updateStudentBatch ? (
              <select
                aria-label="Change student batch"
                disabled={batchSaving}
                value={
                  data.batches.find((b) => b.id === student.batchId)?.name || ""
                }
                onChange={(e) =>
                  handleStudentBatchChange(student, e.target.value)
                }
              >
                {data.batches.map((b) => (
                  <option key={b.id} value={b.name}>
                    {b.name}
                  </option>
                ))}
              </select>
            ) : (
              <b>
                {data.batches.find((b) => b.id === student.batchId)?.name}
              </b>
            )}
          </div>
          {[
            ["Signed up", dateLabel(student.signedUp, true)],
            [
              "Enrolled",
              student.enrolled
                ? dateLabel(student.enrolled, true)
                : "Not enrolled",
            ],
            [
              "Last active",
              student.lastActive ? dateLabel(student.lastActive, true) : "—",
            ],
            ...(student.careerAim ? [["Career aim", student.careerAim]] : []),
            ...(typeof student.atsScore === "number"
              ? [["ATS score", `${student.atsScore}/100`]]
              : []),
            ...(typeof student.readinessScore === "number"
              ? [["Readiness score", `${student.readinessScore}/100`]]
              : []),
          ].map(([k, v]) => (
            <div className="between" key={k}>
              <small>{k}</small>
              <b>{v}</b>
            </div>
          ))}
        </Modal>
      )}
      {modal && (
        <Modal
          title={modal === "add" ? "Add batch" : "Contact us"}
          close={() => {
            if (!pending) setModal(null);
          }}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const value = String(
                new FormData(e.currentTarget).get("value") || ""
              ).trim();
              if (!value) return setError("Please fill in this field.");
              setPending(true);
              setError("");
              try {
                if (modal === "add") {
                  if (
                    data.batches.some(
                      (b) => b.name.toLowerCase() === value.toLowerCase()
                    )
                  )
                    throw new Error("This batch already exists.");
                  setData(await source.addBatch(value));
                  filter("");
                  setToast(value + " added");
                } else {
                  await source.contact(product, value);
                  setToast("Your message was sent.");
                }
                setModal(null);
              } catch (err) {
                setError(
                  err instanceof Error ? err.message : "Please try again."
                );
              } finally {
                setPending(false);
              }
            }}
          >
            {modal === "add" ? (
              <label>
                Batch name
                <input
                  name="value"
                  placeholder={"Batch " + (groups.length + 1)}
                  required
                  autoFocus
                  maxLength={60}
                />
              </label>
            ) : (
              <>
                <p>
                  Enquiry about {product} from {data.user.email}
                </p>
                <label>
                  Message
                  <textarea
                    name="value"
                    required
                    maxLength={2000}
                    defaultValue={"I’d like to know more about " + product + "."}
                  />
                </label>
                {source.demo && (
                  <small>
                    Demo mode. Copy the enquiry to share with your team. No
                    message will be sent.
                  </small>
                )}
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <div className="actions row">
              <button
                className="btn"
                type="button"
                disabled={pending}
                onClick={() => setModal(null)}
              >
                Cancel
              </button>
              {modal === "contact" && source.demo ? (
                <button
                  className="btn primary"
                  type="button"
                  onClick={async (e) => {
                    const field =
                      e.currentTarget.form!.querySelector("textarea")!;
                    try {
                      await navigator.clipboard.writeText(field.value);
                      setModal(null);
                      setToast("Enquiry copied.");
                    } catch {
                      field.select();
                      setError(
                        "Press Ctrl+C or ⌘C to copy the selected message."
                      );
                    }
                  }}
                >
                  Copy enquiry
                </button>
              ) : (
                <button className="btn primary" disabled={pending}>
                  {pending
                    ? "Please wait…"
                    : modal === "add"
                      ? "Add batch"
                      : "Send enquiry"}
                </button>
              )}
            </div>
          </form>
        </Modal>
      )}
      {toast && (
        <div className="toast row" role="status">
          <Check />
          {toast}
        </div>
      )}
    </div>
  );
}
