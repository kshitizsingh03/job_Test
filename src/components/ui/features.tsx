"use client";
import {useEffect, useRef, useState} from "react";
import {AnimatePresence, motion} from "framer-motion";
import {
  Package, Crown, LockKeyhole, LockKeyholeOpen, ChevronRight, ArrowRight,
  Sparkles, BriefcaseBusiness, BookOpenCheck, Contact, PanelsTopLeft,
  CodeXml, Search, X, Users, Star, Megaphone, Headphones, MessagesSquare,
  FileText, ShoppingBag, LogIn, Tags, Banknote, Receipt, GraduationCap,
  CalendarCheck, BadgeCheck, ClipboardList, ChartNoAxesCombined,
  MonitorPlay, UserRoundCheck, Clock, MousePointerClick, Activity,
  TrendingUp, ListChecks, Mail
} from "lucide-react";
import {fmt, series, sum, type Product, type DashboardData,
  type AdminSource} from "./dashboard-data";
import {AIOrbAvatar} from "./ai-orb-avatar";
import {InteractiveHoverButton} from "./interactive-hover-button";
import {PromptInputDynamicGrow} from "./prompt-input-dynamic-grow";
import {TextShimmer} from "./text-shimmer";
import "./features.css";

const services = [
  ["Job Ready", BriefcaseBusiness, "Prepare students for hiring.",
    "Review enrolments, batch participation and student progress."],
  ["LMS", BookOpenCheck, "Deliver courses and track progress.",
    "Organise lessons, run assessments and issue certificates."],
  ["CRM", Contact, "Manage leads and admissions.",
    "Capture enquiries, assign follow-ups and track conversions."],
  ["CMS", PanelsTopLeft, "Publish and manage your website.",
    "Edit pages, organise media and schedule announcements."],
  ["Custom software", CodeXml, "Plan a tool for your team.",
    "Discuss custom workflows, integrations and development support."]
] as const;

type Access = {
  data: DashboardData;
  choose: (product: Product) => void;
};
type Entry = "Products" | "Membership";

export function Catalogue({data, choose, compact = false}:
  Access & {compact?: boolean}) {
  return <div className={compact ? "jr-items" : "jr-catalogue"}>
    {services.map(([name, Icon, summary]) => {
      const open = data.purchases.includes(name);
      const Status = open ? LockKeyholeOpen : LockKeyhole;
      return <button key={name} onClick={() => choose(name)}
        aria-label={(open ? "Open " : "About ") + name}
        className={"jr-service " + (compact ? "" : "panel")}
        data-available={open}>
        <Icon size={compact ? 17 : 22}/>
        <span className="jr-name">
          <b>{name}</b>
          {!compact && <small>{summary}</small>}
        </span>
        <span className="jr-state">
          <Status size={13}/>{open ? "Open" : "Contact us"}
        </span>
      </button>;
    })}
  </div>;
}

export function ServiceInfo({product, contact}: {
  product: Product; contact: () => void;
}) {
  const [, Icon, summary, detail] = services.find(s => s[0] === product)!;
  return <div className="jr-info">
    <div className="row"><span className="tile"><Icon size={19}/></span>
      <span className="locked"><LockKeyhole/>Locked</span>
    </div>
    <h2>{summary}</h2>
    <p>{detail}</p>
    <button className="btn primary" onClick={contact}>
      <Mail/>Contact us
    </button>
  </div>;
}

type MenuProps = Access & {
  entry: Entry; active: boolean; mini: boolean; drawer: boolean;
  showAll: () => void;
};
export function ServiceMenu(props: MenuProps) {
  const {entry, active, mini, drawer, showAll, data, choose} = props;
  const [mode, setMode] = useState<"hover" | "pinned" | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [top, setTop] = useState(60);
  const Icon = entry === "Products" ? Package : Crown;
  const close = () => {clearTimeout(timer.current); setMode(null)};
  function reveal(next: "hover" | "pinned") {
    clearTimeout(timer.current);
    document.dispatchEvent(new CustomEvent("jr:service", {detail: root.current}));
    const y = trigger.current?.getBoundingClientRect().top ?? 60;
    setTop(Math.max(8, Math.min(y, window.innerHeight - 356)));
    setMode(next);
  }
  useEffect(() => {
    if (!mode) return;
    const outside = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {close(); trigger.current?.focus()}
    };
    const switched = (e: Event) => {
      if ((e as CustomEvent).detail !== root.current) close();
    };
    document.addEventListener("jr:service", switched);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    window.addEventListener("resize", close);
    return () => {
      clearTimeout(timer.current);
      document.removeEventListener("jr:service", switched);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("resize", close);
    };
  }, [mode]);
  return <div ref={root} className="jr-entry"
    onPointerEnter={e => {
      if (!drawer && e.pointerType === "mouse" && !mode) reveal("hover");
      clearTimeout(timer.current);
    }}
    onPointerLeave={() => {
      if (mode === "hover") timer.current = setTimeout(close, 180);
    }}>
    <button ref={trigger} aria-label={entry} title={entry}
      aria-current={active ? "page" : undefined} aria-expanded={!!mode}
      onClick={() => mode === "pinned" ? close() : reveal("pinned")}>
      <Icon size={17}/>
      {!mini && <><span>{entry}</span><ChevronRight size={14}/></>}
    </button>
    {mode && <section aria-label={entry + " options"}
      className={"jr-shelf" + (drawer ? " inline" : "")}
      style={drawer ? undefined : {top}}>
      <div className="between"><b>{entry}</b>
        <button aria-label="Close options" onClick={close}><X size={14}/></button>
      </div>
      <Catalogue compact data={data} choose={p => {close(); choose(p)}}/>
      <button className="jr-all" onClick={() => {close(); showAll()}}>
        {entry === "Products" ? "All products" : "All memberships"}
        <ArrowRight size={14}/>
      </button>
    </section>}
  </div>;
}

type Report = readonly [string, string, string, typeof Package];
type Category = readonly [string, typeof Package, readonly Report[]];
const categories: readonly Category[] = [
  ["Sales & Enrollment Reports", ShoppingBag, [
    ["products", "Product Enrollments",
      "Count students enrolled in each product.", LogIn],
    ["sales", "Sales Overview",
      "Compare sales totals across purchased products.", Tags],
    ["payments", "Payments Received",
      "Review incoming payments and their status.", Banknote],
    ["settlements", "Payment Settlements",
      "Check settled amounts and payout dates.", Receipt],
    ["courses", "Course Wise Enrollments",
      "Compare student numbers across courses.", GraduationCap],
    ["events", "Event Enrollments",
      "See registrations for workshops and events.", CalendarCheck],
    ["memberships", "Membership Enrollments",
      "Review active and registered memberships.", BadgeCheck],
    ["gst", "GST Report",
      "Review taxable amounts and GST collected.", FileText]
  ]],
  ["Batch & Progress Reports", Users, [
    ["batches", "Batch Performance",
      "Compare student counts and enrolments by batch.", Users],
    ["sessions", "Sessions",
      "See class schedules and session feedback.", MonitorPlay],
    ["attendance", "Batch Attendance",
      "Review attendance at completed classes.", UserRoundCheck],
    ["time", "Learning Time",
      "Compare time spent learning by batch.", Clock],
    ["progress", "Course Progress",
      "Review completed lessons and pending modules.", ListChecks],
    ["tests", "Assessment Results",
      "Review submissions, scores and pass rates.", ClipboardList]
  ]],
  ["Feedback & Rating Reports", Star, [
    ["ratings", "Course Ratings", "Compare ratings across courses.", Star],
    ["feedback", "Student Feedback", "Read learner survey results.", MessagesSquare]
  ]],
  ["Marketing Reports", Megaphone, [
    ["leads", "Lead Sources", "See where enquiries came from.", MousePointerClick],
    ["campaigns", "Campaigns", "Compare campaign conversions.", TrendingUp]
  ]],
  ["Trainer Reports", Headphones, [
    ["trainers", "Trainer Performance", "Compare trainer outcomes.", GraduationCap],
    ["trainer-hours", "Teaching Hours", "Review trainer session hours.", Clock]
  ]],
  ["Community Analytics", MessagesSquare, [
    ["community", "Community Engagement", "Review posts and replies.", Activity]
  ]],
  ["More Reports", FileText, [
    ["activity", "Active Users", "See daily activity for the past 15 days.", Activity],
    ["signups", "Daily Sign-ups", "See new students over 15 days.", ChartNoAxesCombined]
  ]]
];

type Row = [string, string];
function metrics(id: string, data: DashboardData): Row[] | undefined {
  const {students, batches} = data;
  if (id === "products") {
    return [["Job Ready", fmt(students.filter(s => s.enrolled).length)]];
  }
  if (id === "batches") return batches.map(b => {
    const group = students.filter(s => s.batchId === b.id);
    const count = group.filter(s => s.enrolled).length;
    return [b.name, fmt(count) + " of " + fmt(group.length) + " enrolled"];
  });
  if (id === "activity" || id === "signups") {
    const key = id === "activity" ? "active" : "signups";
    return series(data, "", 15).slice(15).map(d => [d.date, fmt(d[key])]);
  }
  return data.reports?.[id];
}

export function ReportSuite({data, openTrends}: {
  data: DashboardData; openTrends: () => void;
}) {
  const [query, search] = useState("");
  const [category, select] = useState("");
  const [detail, open] = useState<Report | null>(null);
  const term = query.trim().toLowerCase();
  const visible = categories.flatMap(([title, Icon, cards]) => {
    if (category && title !== category) return [];
    const items = cards.filter(([, name, copy]) =>
      (title + " " + name + " " + copy).toLowerCase().includes(term));
    return items.length ? [{title, Icon, items}] : [];
  });
  const result = detail && metrics(detail[0], data);
  function filter(value: string) {select(value); search(""); open(null)}
  return <div className="jr-suite">
    <aside className="jr-index">
      <label className="search row"><Search size={15}/>
        <input type="search" placeholder="Search reports" value={query}
          aria-label="Search reports" onChange={e => {
            search(e.target.value); select(""); open(null);
          }}/>
      </label>
      <h2>Categories</h2>
      <div className="jr-categories">
        <button aria-pressed={!category} onClick={() => filter("")}>
          <Package size={16}/>All reports
        </button>
        {categories.map(([title, Icon]) =>
          <button key={title} aria-pressed={category === title}
            onClick={() => filter(title)}><Icon size={16}/>{title}</button>)}
      </div>
      <button className="jr-advanced" onClick={openTrends}>
        <Sparkles size={19}/><b>Advanced Analytics <ArrowRight size={14}/></b>
        <span>Compare dates, activity and batches.</span>
      </button>
    </aside>
    <div className="jr-content">
      {detail ? <section className="panel jr-report-detail">
        <button className="link" onClick={() => open(null)}>← Back to reports</button>
        <h2>{detail[1]}</h2><p>{detail[2]}</p>
        {result ? (result.length ? <table><tbody>
          {result.map(([label, value], i) =>
            <tr key={i}><th scope="row">{label}</th><td>{value}</td></tr>)}
        </tbody></table> : <p>No records for this report yet.</p>)
          : <p role="status">This report needs a connected data source.</p>}
      </section> : visible.map(({title, Icon, items}) =>
        <section className="jr-category" key={title}>
          <h2><Icon size={17}/>{title}</h2>
          <div className="jr-reports">
            {items.map(item => {
              const [id, label, copy, Glyph] = item;
              return <button key={id} className="panel jr-report"
                aria-label={label} onClick={() => open(item)}>
                <Glyph size={21}/><b>{label}</b><span>{copy}</span>
              </button>;
            })}
          </div>
        </section>)}
      {!detail && !visible.length &&
        <div className="panel details">No matching reports.
          <button className="link" onClick={() => filter("")}>Clear search</button>
        </div>}
    </div>
  </div>;
}

const questions = [
  "How many students were active today?",
  "Which batch has the most students?",
  "Summarise the last 15 days."
];
function snapshot(data: DashboardData, question: string) {
  const days = series(data, "", 15).slice(15);
  const q = question.toLowerCase();
  if (question === questions[0] || (q.includes("active") && q.includes("today"))) {
    return fmt(days[14].active) + " students were active today across all batches.";
  }
  if (question === questions[1] || q.includes("batch")) {
    const largest = data.batches.map(b => ({
      name: b.name, count: data.students.filter(s => s.batchId === b.id).length
    })).sort((a,b) => b.count - a.count)[0];
    return largest?.count
      ? `${largest.name} leads with ${fmt(largest.count)} students across ${fmt(data.batches.length)} batches (${fmt(data.students.length)} total learners).`
      : `There are ${fmt(data.students.length)} learners with no batches assigned yet.`;
  }
  if (q.includes("readiness") || q.includes("score")) {
    const avgScore = data.students.length
      ? Math.round(data.students.reduce((acc, s) => acc + (Number(s.readinessScore) || 0), 0) / data.students.length)
      : 0;
    return `Average cohort readiness is ${avgScore}/100 across ${fmt(data.students.length)} students, with ${fmt(days[14].active)} active today.`;
  }
  return fmt(sum(days, "signups")) + " sign-ups and " +
    fmt(sum(days, "enrolments")) + " enrolments in the last 15 days across " +
    fmt(data.students.length) + " total learners.";
}

type ChatTurn = {
  id: string;
  role: "user" | "assistant";
  text: string;
};

export function Assistant({data, source}: {
  data: DashboardData; source: AdminSource;
}) {
  const live = data.aiEnabled ? source.ask : undefined;
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState("");
  const threadRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (threadRef.current) {
      threadRef.current.scrollTop = threadRef.current.scrollHeight;
    }
  }, [messages, busy]);

  async function ask(question: string) {
    const clean = question.trim();
    if (busy || !clean) return;
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: "user", text: clean },
    ]);
    setInput("");
    setBusy(true);
    try {
      const reply = live
        ? await live(clean)
        : snapshot(data, clean);
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: "assistant", text: reply },
      ]);
    } catch {
      const fallback = snapshot(data, clean);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: `${fallback}\n\n(Live AI is offline right now — showing instant workspace totals.)`,
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="jr-ai-shell">
      {messages.length === 0 ? (
        <div className="jr-ai-greeting">
          <div className="jr-ai-greet-title">
            Hi there <span aria-hidden="true">👋</span>
          </div>
          <p className="jr-ai-greet-sub">How can we help?</p>
        </div>
      ) : (
        <div className="jr-ai-thread" ref={threadRef} aria-live="polite">
          <AnimatePresence initial={false}>
            {messages.map((m) => (
              <motion.div
                key={m.id}
                initial={{ opacity: 0, y: 8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className={`jr-ai-msg ${m.role === "user" ? "is-user" : "is-assistant"}`}
              >
                {m.role === "assistant" && (
                  <AIOrbAvatar size="sm" shape="circle" preset="ember" />
                )}
                <div className="jr-ai-bubble">{m.text}</div>
              </motion.div>
            ))}
          </AnimatePresence>
          {busy && (
            <div className="jr-ai-msg is-assistant">
              <AIOrbAvatar size="sm" shape="circle" preset="ember" thinking />
              <div className="jr-ai-bubble">
                <TextShimmer className="text-xs font-medium [--base-color:#78716c] [--base-gradient-color:#ec7d43]">
                  Thinking...
                </TextShimmer>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="jr-ai-prompts">
        {questions.map((q) => (
          <InteractiveHoverButton
            key={q}
            text={q}
            hoverText="Ask now"
            disabled={busy}
            onClick={() => ask(q)}
          />
        ))}
      </div>

      <PromptInputDynamicGrow
        value={input}
        onChange={setInput}
        onSubmit={(text) => ask(text)}
        busy={busy}
        placeholder="Ask us a question"
      />
    </div>
  );
}
