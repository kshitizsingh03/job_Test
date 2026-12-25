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
  CircleUserRound, Mail as MailCredit,
  Package,
  Crown,
  BookOpen,
  Users,
  ChartNoAxesCombined,
  Settings,
  ChevronsUpDown,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Bell,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Wallet,
  ArrowRight,
  Plus,
  Menu,
  X,
  Activity,
  Layers,
  ChartSpline,
  LockKeyhole,
  Search,
  Check,
  Download,
  BriefcaseBusiness,
  LayoutGrid,
  CheckCheck,
  GraduationCap,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { AIOrbAvatar } from "./ai-orb-avatar";
import { switchTo } from "../../lms/ProductSwitch";
import {
  apiSource,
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
import { Assistant, Catalogue, ReportSuite, ServiceInfo, ServiceMenu } from "./features";
import "./dashboard.css";
import {useSteps} from '../../useSteps.js';
import { StudentPlans, PlanBadge } from './StudentPlans';
import { rosterPlans } from '../../../data/studentPlans.js';
import {ClientPayments,ClientSettings,PaymentNotice,date as paymentDate} from '../../commerce/Panels.jsx';
import AdminProfile,{useMailProfile} from '../../pages/admin/AdminProfile.jsx';
import AdminSettingsPage from '../../pages/admin/AdminSettingsPage.jsx';
import { PlacementDesk, TeamAccess } from './PlacementDesk.jsx';

const pages = [
  ["Home", House],
  ["Products", Package],
  ["Membership", Crown],
  ["Learners", BookOpen],
  ["Users", Users],
  ["Analytics", ChartNoAxesCombined],
  ["Payments",Wallet],
  ["Profile",CircleUserRound],
  ["Settings", Settings],
] as const;
export type Page = (typeof pages)[number][0];
type View = "Overview" | "Active users" | "Views" | "Sign-ups" | "Enrolments";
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
  dialogClass = "",
  headerIcon,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  dialogClass?: string;
  headerIcon?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className={title === "Menu" ? "drawer" : dialogClass}
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialoginner">
        <div className="between">
          <h2 style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
            {headerIcon}
            <span>{title}</span>
          </h2>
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
  useEffect(()=>{window.dispatchEvent(new Event("jr:product-ready"));},[]);
  useEffect(()=>{
    if(!source.load || !initial.commerce)return;
    let mounted=true;
    let loading=false;
    const sync=async()=>{
      if(document.hidden||loading)return;
      loading=true;
      try{
        const updated=await source.load();
        if(mounted)setData(prev=>Number(updated.commerce?.journal?.[0]?.id||0)<Number(prev.commerce?.journal?.[0]?.id||0)?prev:updated);
      }catch{/* Keep the last verified state on transient failures. */}
      finally{loading=false}
    };
    const timer=window.setInterval(sync,60000);
    document.addEventListener('visibilitychange',sync);
    return ()=>{mounted=false;window.clearInterval(timer);document.removeEventListener('visibilitychange',sync)};
  },[source,initial]);
  const {location, params, change, visit, close, back}=useSteps();
  const routes:Record<Page,string>={Home:'/admin',Products:'/admin/products',Membership:'/admin/membership',
    Learners:'/admin/learners',Users:'/admin/students',Analytics:'/admin/analytics',Payments:'/admin/payments',Profile:'/admin/profile',Settings:'/admin/settings'};
  const tools:Record<string,string>={desk:'/admin/job-ready',jobs:'/admin/jobs',posts:'/admin/announcements',
    invite:'/admin/invite',paid:'/admin/onboarding'};
  const path=location.pathname.replace(/\/$/,'');
  const tool=path==='/admin/posters'?'posts':Object.keys(tools).find(k=>tools[k]===path)||'';
  const audit=path==='/admin/admins';
  const page:Page=tool?'Products':audit?'Settings':(Object.keys(routes) as Page[]).find(p=>routes[p]===path)||initialPage;
  const jobOpen=!!tool;
  const batch=params.get('batch')||'';
  const planFilter=page==="Users" ? rosterPlans.find(p=>p.id===params.get('plan'))?.id || '' : '';
  const trends=params.get('trends')==='1';
  const setTrends=(enabled:boolean)=>enabled?change({trends:1},false,'trends'):close('trends');
  const view=(params.get('metric') || (page==="Analytics"?"Active users":"Overview")) as View;
  const setView=(metric:View)=>change({metric});
  const withBatch=(url:string,id:string)=>url+(id?'?batch='+encodeURIComponent(id):'');
  function openTool(next:string,id=""){
    setMenu("");
    visit(withBatch(tools[next]||tools.desk,id));
  }
  const setTool=(next:string)=>openTool(next,batch);
  useEffect(()=>{setMenu("");setQuery("");setOffset(0);setStatus("All students");
    window.scrollTo(0,0)},[path,batch,planFilter]);

  const pref = "jobready:"+(data.commerce?.slug||"main")+":" + data.user.email + ":";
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
  const [collapsed] = useState(false);
  const [theme] = useState("light");
  const [search, setSearch] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const [sort, setSort] = useState<{
    key: "name" | "count" | "enrolled" | "active" | "rate";
    dir: number;
  }>({ key: "name", dir: 1 });
  const [dense, setDense] = useState(() => saved("dense") === "yes");
  const [menu, setMenu] = useState("");
  const modal=params.get('dialog');
  const setModal=(kind:string|null)=>kind?change({dialog:kind},false,'dialog'):close('dialog');
  const aiOpen=params.has("ai");
  const setAiOpen=(open:boolean)=>open?change({ai:1},false,'ai'):aiOpen&&close('ai');
  const [aiHover, setAiHover] = useState(false);
  const [product, setProduct] = useState<Product>("Job Ready");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [pending, setPending] = useState(false);
  const [batchSaving, setBatchSaving] = useState(false);
  const [read, setRead] = useState(() => saved("read") === data.today);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All students");
  const [offset, setOffset] = useState(0);
  const student=data.students.find(s=>s.id===params.get('student'))||null;
  const setStudent=(s:Student|null)=>s?change({student:s.id},false,'student'):close('student');
  const mail=useMailProfile();
  const name = mail.profile?.name||displayName(data.user);
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  const hasJob = data.purchases.includes("Job Ready");
  const hero = page === "Home" || (page === "Analytics" && trends);
  const restricted =
    !hasJob &&
    (jobOpen || hero || page === "Analytics" || page === "Learners" || page === "Users");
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
      (!planFilter || (s.planId || "free") === planFilter) &&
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
      if (e.key === "Escape") {
        setMenu("");
        if(!modal&&!student&&!menu)setAiOpen(false);
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [location.key,modal,student,menu]);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(""), 3500);
      return () => clearTimeout(t);
    }
  }, [toast]);
  function filter(id:string){change({batch:id});}
  function go(p: Page,id=""){
    setSearch("");setMenu("");
    visit(withBatch(routes[p],id));
    onNavigate?.(p);
  }
  function launch(
    kind: "add" | "contact" | "info",
    p: Product = "Job Ready"
  ) {
    setError("");
    setProduct(p);
    setModal(kind);
  }
  function choose(p: Product) {
    setMenu("");
    if(p === "LMS" && data.purchases.includes(p)) {
      switchTo("LMS",()=>visit("/admin/lms"),()=>{void import("../../lms/Live").catch(()=>{});});
      return;
    }
    const url = data.productLinks?.[p];
    if (data.purchases.includes(p) && p === "Job Ready") {
      openTool("desk");
      onNavigate?.("Products");
      window.scrollTo(0, 0);
    } else if (
      data.purchases.includes(p) &&
      url &&
      /^\/(?![/\\])|^https:\/\//.test(url)
    ) {
      window.location.assign(url);
    } else {
      launch("info", p);
    }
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
  const planPanel = <StudentPlans students={roster} selected={planFilter} home={page==="Home"}
    batchName={data.batches.find(b=>b.id===batch)?.name}
    choose={plan=>{
      if(page==="Users"){
        setQuery("");setOffset(0);setStatus("All students");
        change({plan});
      }else{
        const next=new URLSearchParams();
        if(batch)next.set("batch",batch);
        if(plan)next.set("plan",plan);
        visit(routes.Users+(next.size?"?"+next:""));
      }
    }}/>;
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
                  {!home && b.name.toLowerCase() !== "unassigned" ?
                    <button className="link" onClick={e=>{e.stopPropagation();openTool("invite",b.id)}}>Add student <Plus size={15}/></button>
                    : <ChevronRight size={17} />}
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
        "Current plan","Latest receipt (INR)","Discount (INR)","Plan expiry",
        "Phone","College","Stream",
        "Batch",
        "Signed up",
        "Enrolled",
        "Last active",
      ],
      ...filtered.map((s) => [
        s.id,
        s.name,
        s.email,
        s.planName || "Free",String(s.paidAmountInr ?? ""),String(s.discountInr ?? ""),s.planExpiresAt,
        s.onboarding?.phone,s.onboarding?.college,s.onboarding?.stream,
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
    Products: jobOpen ? "Job Ready" : "Products",
    Membership: "Membership",
    Learners: "Learners",
    Users: "Users",
    Analytics: trends ? "Advanced Analytics" : "Analytics Suite",
    Payments: "Payments",
    Profile: "Profile",
    Settings: "Settings",
  };
  const subtitles: Record<Page, string> = {
    Home:
      (ranges.find((r) => r.id === range)?.long || "") +
      " · compared with the previous period",
    Products: jobOpen
      ? "Manage students, batch invitations and placement drives."
      : "Your active products. Manage other services in Membership.",
    Membership: "Manage the products available to your workspace.",
    Learners: "Create batches and review student participation.",
    Users:
      fmt(roster.length) +
      " students " +
      (selected ? "in " + selected.name : "across " + data.batches.length + " batches"),
    Analytics: trends
      ? "Compare learning activity and acquisition over time."
      : "Track enrollments, batches, and student activity across your platform.",
    Payments: "Wallet, student payments and account history.",
    Profile: "Manage your details and the email address used for student invitations.",
    Settings: "Your account and dashboard preferences.",
  };
  const nav = (drawer = false) => {
    const mini = !drawer && collapsed;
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
              {p === "Products" || p === "Membership" ? (
                <ServiceMenu
                  entry={p}
                  active={page === p}
                  mini={mini}
                  drawer={drawer}
                  data={data}
                  choose={choose}
                  showAll={() => go(p)}
                />
              ) : (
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
              )}
            </div>
          ))}
        </nav>
        {hasJob && !drawer && (
          <div className="railfoot">
            <div className="jr-ai-rail-wrap">
              <motion.button
                type="button"
                className={`jr-ai-circle-btn ${aiOpen ? "is-open" : ""}`}
                aria-label={aiOpen ? "Close Ask AI" : "Ask AI"}
                aria-expanded={aiOpen}
                whileHover={{ scale: 1.07 }}
                whileTap={{ scale: 0.94 }}
                transition={{ type: "spring", stiffness: 450, damping: 26 }}
                onMouseEnter={() => setAiHover(true)}
                onMouseLeave={() => setAiHover(false)}
                onFocus={() => setAiHover(true)}
                onBlur={() => setAiHover(false)}
                onClick={() => {
                  setMenu("");
                  setAiHover(false);
                  setAiOpen(!aiOpen);
                }}
              >
                {aiOpen ? (
                  <ChevronDown size={22} />
                ) : (
                  <AIOrbAvatar size="lg" shape="circle" preset="ember" />
                )}
              </motion.button>

              <AnimatePresence>
                {aiHover && !aiOpen && (
                  <motion.div
                    role="tooltip"
                    initial={{ opacity: 0, x: -6, scale: 0.94 }}
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    exit={{ opacity: 0, x: -4, scale: 0.95 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="jr-ai-need-help"
                  >
                    Need help?
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        )}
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
            <button onClick={()=>go("Payments")}
              className="balance row"
              aria-label={"Total credit " + rupees(data.creditPaise)}
            >
              <Wallet size={15} />
              <span>Total credit</span>
              <b>{rupees(data.creditPaise)}</b>
            </button>
            {hasJob&&<button className="balance row jr-mail-credit" title="Email credits · Invite a student"
              aria-label={'Email credits '+(mail.profile?.credits??'')+'. Send onboarding email'}
              onClick={()=>{
                if(tool!=='invite')openTool('invite',batch);
                else {const node=document.getElementById('send-invitation');node?.focus();node?.scrollIntoView({block:'center'})}
              }}>
              <MailCredit size={15}/><span>Email credits</span><b>{mail.profile?.credits??'—'}</b>
            </button>}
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
                        <PlanBadge student={s}/><small>{s.id.slice(0, 8)}</small>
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
                {hasJob && (!read || data.commerce?.balance<0) && <i />}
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
                  {data.commerce?.journal?.slice(0,3).map((r:any)=>
                    <button key={r.id} onClick={()=>go("Payments")}>{r.kind}{Number(r.delta)?' · '+rupees(Number(r.delta)):''} <ArrowRight/></button>)}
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
          {page!=="Payments"&&data.commerce&&<PaymentNotice billing={data.commerce} open={()=>go("Payments")}/>}
          {(page!=="Home" || batch || params.size>0) && <button className="link jr-back" onClick={()=>back(jobOpen&&tool!=="desk"?tools.desk:"/admin")}><ChevronLeft size={16}/> Back</button>}
          <div className="intro between">
            <div>
              <h1>{tool==='paid'?'Student payments':audit?'Access & audit':titles[page]}</h1>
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
            {page === "Products" && jobOpen && (
              <button className="btn" onClick={() => go("Products")}>
                <Package />
                All products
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
          {page === "Analytics" &&
            !restricted &&
            (trends ? (
              <button className="link jr-back" onClick={() => setTrends(false)}>
                <ChevronLeft />
                All reports
              </button>
            ) : (
              <ReportSuite data={data} openTrends={() => setTrends(true)} />
            ))}
          {hero && !restricted && (
            <>
              <Kpis
                rows={rows}
                past={past}
                open={(k) => setView(metricMap[k])}
              />
              {page==="Home" && planPanel}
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
          {(page === "Membership" || (page === "Products" && !jobOpen)) && (
            <Catalogue ownedOnly={page === "Products"} data={data} choose={choose} />
          )}
          {(page==="Payments"||tool==="paid")&&<ClientPayments data={data} refresh={async()=>setData(await source.load())}
            assign={async (id:string,b:string)=>{if(source.updateStudentBatch)setData(await source.updateStudentBatch(id,b))}}/>}
          {page === "Products" && jobOpen && tool!=="paid" && hasJob && (
            <PlacementDesk refresh={async()=>setData(await source.load())} mail={mail} openProfile={()=>go("Profile")} data={data} tool={tool} setTool={setTool} initialBatch={batch}
              createBatch={()=>launch("add")} students={()=>go("Users",batch)}
              move={async (id:string,target:string)=>{
                if (!source.updateStudentBatch) throw new Error("Batch assignments are unavailable.");
                setData(await source.updateStudentBatch(id,target));
              }} paid={()=>go("Payments")}/>
          )}
          {page === "Users" && !restricted && (
            <>
              <div className="row" style={{flexWrap:"wrap",gap:12}}>
                {add}
                <button className="btn" onClick={()=>openTool("invite",batch)}>Add student / invite</button>
              </div>
              {slider}
              {planPanel}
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
                        <th>Current plan</th>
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
                            <button onClick={e=>{e.stopPropagation();setStudent(s)}}>
                              {s.name}
                              <small>{s.email}</small>
                            </button>
                          </td>
                          <td>
                            <PlanBadge student={s}/>
                            {s.paidAmountInr!=null && <small>Received {rupees(s.paidAmountInr*100)}</small>}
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

          {page==="Profile"&&<AdminProfile mail={mail} onSignOut={onSignOut} invite={hasJob?()=>openTool('invite'):null}/>}
          {audit && <AdminSettingsPage/>}
          {page==="Settings"&&!audit&&<ClientSettings data={data} refresh={async()=>setData(await source.load())}/>}
          {page === "Settings" && !audit && (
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
                        onClick={() => visit("/admin/admins")}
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
              {data.user.role==="super_admin" && <TeamAccess/>}
              <section className="panel details">
                <h2>Display preferences</h2> 
                <label className="between">
                  Appearance
                  <span className="pill">Light</span>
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
          <div className="between"><small>Current plan</small><PlanBadge student={student}/></div>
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
            ...(student.paidAmountInr!=null?[["Amount received",rupees(student.paidAmountInr*100)]]:[]),
            ...(student.discountInr?[["Discount",rupees(student.discountInr*100)]]:[]),
            ...(student.paidAt?[["Payment date",paymentDate(student.paidAt)]]:[]),
            ...(student.planExpiresAt?[["Plan expires",paymentDate(student.planExpiresAt)]]:[]),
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
            ...(student.onboarding?.phone?[["Phone",student.onboarding.phone]]:[]),
            ...(student.onboarding?.college?[["College",student.onboarding.college]]:[]),
            ...(student.onboarding?.stream?[["Stream",student.onboarding.stream]]:[]),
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
      {(modal === "add" || modal === "contact") && (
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
      {modal === "info" && (
        <Modal title={product} close={() => setModal(null)}>
          <ServiceInfo
            product={product}
            contact={() => launch("contact", product)}
          />
        </Modal>
      )}
      {hasJob && (
        <div className="jr-ai-mobile-wrap">
          <motion.button
            type="button"
            className={`jr-ai-circle-btn ${aiOpen ? "is-open" : ""}`}
            aria-label={aiOpen ? "Close Ask AI" : "Ask AI"}
            aria-expanded={aiOpen}
            whileHover={{ scale: 1.07 }}
            whileTap={{ scale: 0.94 }}
            transition={{ type: "spring", stiffness: 450, damping: 26 }}
            onClick={() => {
              setMenu("");
              setAiOpen(!aiOpen);
            }}
          >
            {aiOpen ? (
              <ChevronDown size={22} />
            ) : (
              <AIOrbAvatar size="lg" shape="circle" preset="ember" />
            )}
          </motion.button>
        </div>
      )}

      <AnimatePresence>
        {hasJob && aiOpen && (
          <motion.aside
            aria-label="Ask AI"
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="jr-ai-popover"
          >
            <div className="jr-ai-popover-head">
              <div className="jr-ai-popover-brand">
                <AIOrbAvatar size="sm" shape="circle" preset="ember" />
                <b>JobReady AI</b>
              </div>
              <button
                type="button"
                className="icon"
                aria-label="Close Ask AI"
                onClick={() => setAiOpen(false)}
              >
                <X size={16} />
              </button>
            </div>
            <Assistant data={data} source={source} />
          </motion.aside>
        )}
      </AnimatePresence>
      {toast && (
        <div className="toast row" role="status">
          <Check />
          {toast}
        </div>
      )}
    </div>
  );
}
