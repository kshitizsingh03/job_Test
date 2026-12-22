"use client";
import {useState,useId,useEffect,useRef,useCallback, type ReactNode, type KeyboardEvent as ReactKeyboardEvent} from "react";
import {ArrowUpRight,ArrowDownRight,ChartArea,Table2} from "lucide-react";
import {fmt,dateLabel,sum,type Day,type Metric} from "./dashboard-data";

type Period={rows:Day[];past:Day[]};
type DashboardPoint={current:number;previous:number;tick:string;label:string};
const labels={signups:"Daily sign-ups",active:"Active users",views:"Total views",enrolments:"Enrolments"};

function useElementWidth(ref:{current:HTMLDivElement|null},view:string) {
  const [width,setWidth]=useState(0);
  useEffect(()=>{
    const el=ref.current;
    if(!el)return;
    const measure=()=>setWidth(el.clientWidth);
    measure();
    const observer=new ResizeObserver(measure);
    observer.observe(el);
    return ()=>observer.disconnect();
  },[ref,view]);
  return width;
}
function useBlockReducedMotion(){
  return typeof window!=="undefined"&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
function IconButton({label,pressed,onClick,children}:{
  label:string;pressed:boolean;onClick:()=>void;children:ReactNode;
}){
  return <button type="button" title={label} aria-label={label} aria-pressed={pressed} onClick={onClick}>{children}</button>
}

function aggregate(rows:Day[],key:Metric){
  return sum(rows,key)/(key==="active"?rows.length:1);
}
function grouped(rows:Day[],metric:Metric) {
  const step=rows.length>90?Math.ceil(rows.length/12):rows.length>30?7:1;
  const result:{label:string;tick:string;value:number}[]=[];
  for(let i=0;i<rows.length;i+=step){
    const slice=rows.slice(i,i+step);
    const tick=dateLabel(slice[0].date);
    const label=step===1?dateLabel(slice[0].date,true):tick+" – "+dateLabel(slice[slice.length-1].date);
    result.push({label,tick,value:aggregate(slice,metric)});
  }
  return result;
}
export function Kpis({rows,past,open}:Period&{open:(key:Metric)=>void}){
  const keys:Metric[]=["signups","active","views","enrolments"];
  return <section className="kpis" aria-label="Key metrics">
    {keys.map((key,i)=>{
      const prev=sum(past,key),now=sum(rows,key),up=now>=prev,Arrow=up?ArrowUpRight:ArrowDownRight;
      return <button key={key} className="kpi panel" onClick={()=>open(key)}>
        <span className="kpi-label">{["Avg. daily sign-ups","Avg. active users","Total views","Enrolments"][i]}</span>
        <span className="kpi-content between">
          <span><strong>{fmt(i<2?now/rows.length:now)}</strong>
            <span className="row deltaline"><span className={"delta "+(up?"":"down")}>
              <Arrow size={12} strokeWidth={2.25}/>
              {prev?(up?"+":"−")+(Math.abs(now-prev)*100/prev).toFixed(1)+"%":now?"New":"0.0%"}</span>
              <span className="prior">vs prior</span>
            </span>
          </span>
          <Sparkline values={grouped(rows,key).map(s=>s.value)} good={up}/>
        </span>
      </button>
    })}
  </section>
}

function Sparkline({ values, good }: { values: number[]; good: boolean }) {
  const w = 76;
  const h = 30;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pts = values.map((v, i) => [
    (i / (values.length - 1)) * (w - 4) + 2,
    h - 3 - ((v - min) / (max - min || 1)) * (h - 6),
  ]);
  const d = smoothPath(pts);
  const last = pts[pts.length - 1];
  const gid = useId();
  return (
    <svg
      aria-hidden="true"
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      className="spark"
    >
      <defs>
        <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--bjork-text)" stopOpacity="0.1" />
          <stop offset="1" stopColor="var(--bjork-text)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path
        d={`${d} L ${last[0]} ${h} L ${pts[0][0]} ${h} Z`}
        fill={`url(#${gid})`}
      />
      <path
        d={d}
        fill="none"
        stroke="var(--bjork-text-soft)"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx={last[0]}
        cy={last[1]}
        r="2.75"
        fill={good ? "var(--blk-success)" : "var(--blk-error)"}
        stroke="var(--bjork-surface)"
        strokeWidth="1.5"
      />
    </svg>
  );
}

// Monotone cubic interpolation, so the curve never overshoots the data.
function smoothPath(pts: number[][]) {
  if (pts.length < 2) return "";
  const n = pts.length;
  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i += 1) {
    dx.push(pts[i + 1][0] - pts[i][0]);
    slope.push((pts[i + 1][1] - pts[i][1]) / (dx[i] || 1));
  }
  const m: number[] = [slope[0]];
  for (let i = 1; i < n - 1; i += 1) {
    m.push(
      slope[i - 1] * slope[i] <= 0
        ? 0
        : (3 * (dx[i - 1] + dx[i])) /
            ((2 * dx[i] + dx[i - 1]) / slope[i - 1] +
              (dx[i] + 2 * dx[i - 1]) / slope[i]),
    );
  }
  m.push(slope[n - 2]);
  let d = `M ${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
  for (let i = 0; i < n - 1; i += 1) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const h = dx[i] / 3;
    d += ` C ${(x0 + h).toFixed(2)} ${(y0 + m[i] * h).toFixed(2)}, ${(x1 - h).toFixed(2)} ${(y1 - m[i + 1] * h).toFixed(2)}, ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  }
  return d;
}

/* ----------------------------------------------------------------------------------------------------------
 * Learning metrics chart: current period area, previous period dashed, crosshair tooltip, keyboard stepping and a
 * table view.
 * -------------------------------------------------------------------------------------------------------- */

const CHART_H = 236;
const PAD = { top: 16, right: 12, bottom: 28, left: 52 };

function niceMax(value: number) {
  if (value <= 0) return 4;
  const exp = Math.pow(10, Math.floor(Math.log10(value)));
  const f = value / exp;
  const nice =
    f <= 1
      ? 1
      : f <= 1.5
        ? 1.5
        : f <= 2
          ? 2
          : f <= 2.5
            ? 2.5
            : f <= 3
              ? 3
              : f <= 4
                ? 4
                : f <= 5
                  ? 5
                  : f <= 6
                    ? 6
                    : f <= 8
                      ? 8
                      : 10;
  return nice * exp;
}

export function Chart({rows,past,metric,animate=true}:Period&{metric:Metric;animate?:boolean}) {
  const now=grouped(rows,metric), before=grouped(past,metric);
  const points:DashboardPoint[]=now.map((v,i)=>({...v,current:v.value,previous:before[i].value}));
  const title=rows.length>30&&metric==="signups"?"Sign-ups":labels[metric];
  const rangeLabel="Last "+rows.length+" days";
  const compact=(v:number)=>v>=1000?fmt(v/1000)+"k":fmt(v);
  const formatValue=fmt;
  const [view, setView] = useState<"chart" | "table">("chart");
  const [hover, setHover] = useState<number | null>(null);
  const plotRef = useRef<HTMLDivElement>(null);
  const width = useElementWidth(plotRef,view);
  const reduce = useBlockReducedMotion();
  const [revealed, setRevealed] = useState(!animate);
  const titleId = useId();
  const descId = useId();
  const gradId = useId();
  const clipId = useId();
  useEffect(() => {
    if (!animate || reduce) return;
    const id = window.requestAnimationFrame(() => setRevealed(true));
    return () => window.cancelAnimationFrame(id);
  }, [animate, reduce]);
  const shown = revealed || reduce;
  const total = aggregate(rows,metric);
  const totalPrev = aggregate(past,metric);
  const max = niceMax(
    Math.max(...points.map((p) => Math.max(p.current, p.previous))) * 1.08,
  );
  const w = Math.max(width, 240);
  const innerW = w - PAD.left - PAD.right;
  const innerH = CHART_H - PAD.top - PAD.bottom;
  const x = useCallback(
    (i: number) =>
      PAD.left +
      (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW),
    [innerW, points.length],
  );
  const y = (v: number) => PAD.top + innerH - (v / max) * innerH;
  const cur = points.map((p, i) => [x(i), y(p.current)]);
  const prev = points.map((p, i) => [x(i), y(p.previous)]);
  const curD = smoothPath(cur);
  const prevD = smoothPath(prev);
  const areaD = `${curD} L ${x(points.length - 1)} ${PAD.top + innerH} L ${x(0)} ${PAD.top + innerH} Z`;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const labelEvery = Math.ceil(
    points.length / Math.max(2, Math.floor(innerW / 64)),
  );
  const pickIndex = (clientX: number) => {
    const rect = plotRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const px = clientX - rect.left - PAD.left;
    return Math.max(
      0,
      Math.min(
        points.length - 1,
        Math.round((px / innerW) * (points.length - 1)),
      ),
    );
  };
  const onKeyDown = (event: ReactKeyboardEvent) => {
    const last = points.length - 1;
    const at = hover ?? last;
    let next: number | null = null;
    if (event.key === "ArrowRight")
      next = Math.min(last, hover === null ? last : at + 1);
    else if (event.key === "ArrowLeft")
      next = Math.max(0, hover === null ? last : at - 1);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    else if (event.key === "Escape") {
      setHover(null);
      return;
    } else return;
    event.preventDefault();
    setHover(next);
  };
  const active = hover !== null ? points[hover] : null;
  const delta = active && active.previous
    ? ((active.current - active.previous) / active.previous) * 100
    : 0;
  const tipLeft = hover !== null ? x(hover) : 0;
  const tipFlip = tipLeft > w - 190;
  const change = totalPrev ? ((total - totalPrev) / totalPrev) * 100 : 0;
  return (
    <section
      aria-labelledby={titleId}
      className="panel chart"
    >
      <div className="charthead">
        <div className="charttitle">
          <h2 id={titleId}>
            {title}
          </h2>
          <p className="chartvalue">
            <span className="chartnumber">
              {formatValue(total)}{metric==="active"?" avg.":""}
            </span>
            <span>
              {!totalPrev && total ? "New" : (change >= 0 ? "+" : "−")+Math.abs(change).toFixed(1)+"%"} vs prior period
            </span>
          </p>
        </div>
        <div className="charttools">
          <ul
            className="legend"
            aria-label="Legend"
          >
            <li className="row">
              <span
                aria-hidden="true"
                className="sample"
              />
              This period
            </li>
            <li className="row">
              <svg
                aria-hidden="true"
                width="14"
                height="2"
              >
                <line
                  x1="0"
                  x2="14"
                  y1="1"
                  y2="1"
                  stroke="var(--blk-chart-ghost)"
                  strokeWidth="1.5"
                  strokeDasharray="3 3"
                />
              </svg>
              Prior period
            </li>
          </ul>
          <div
            className="viewtoggle"
            role="group"
            aria-label="View"
          >
            <IconButton
              label="Chart view"
              pressed={view === "chart"}
              onClick={() => setView("chart")}
            >
              <ChartArea />
            </IconButton>
            <IconButton
              label="Table view"
              pressed={view === "table"}
              onClick={() => setView("table")}
            >
              <Table2 />
            </IconButton>
          </div>
        </div>
      </div>
      {view === "chart" ? (
        <div
          ref={plotRef}
          role="img"
          tabIndex={0}
          aria-labelledby={titleId}
          aria-describedby={descId}
          onKeyDown={onKeyDown}
          onPointerMove={(e) => setHover(pickIndex(e.clientX))}
          onPointerLeave={() => setHover(null)}
          onBlur={() => setHover(null)}
          className="plot"
          style={{ height: CHART_H }}
        >
          <p id={descId} className="sr-only">
            {rangeLabel}: {formatValue(total)} {title.toLowerCase()} against {formatValue(totalPrev)}{" "}
            in the prior period. Use the left and right arrow keys to read each
            point.
          </p>
          {width > 0 && (
            <svg
              width={w}
              height={CHART_H}
              className="drawing"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
                  <stop
                    offset="0"
                    stopColor="var(--bjork-accent)"
                    stopOpacity="0.22"
                  />
                  <stop
                    offset="1"
                    stopColor="var(--bjork-accent)"
                    stopOpacity="0"
                  />
                </linearGradient>
                <clipPath id={clipId}>
                  <rect
                    x={0}
                    y={0}
                    width={w}
                    height={CHART_H}
                    style={{
                      transformOrigin: `${PAD.left}px 0`,
                      transform: shown ? "scaleX(1)" : "scaleX(0)",
                      transition:
                        animate && !reduce
                          ? "transform 700ms cubic-bezier(0.23,1,0.32,1)"
                          : "none",
                    }}
                  />
                </clipPath>
              </defs>
              {ticks.map((t) => (
                <g key={t}>
                  <line
                    x1={PAD.left}
                    x2={w - PAD.right}
                    y1={y(t)}
                    y2={y(t)}
                    stroke="var(--bjork-border)"
                    strokeDasharray={t === 0 ? undefined : "2 4"}
                  />
                  <text
                    x={PAD.left - 10}
                    y={y(t)}
                    dy="0.32em"
                    textAnchor="end"
                    className="axis"
                  >
                    {compact(t)}
                  </text>
                </g>
              ))}
              {points.map((p, i) => {
                const last = points.length - 1;
                // Every nth tick, plus the last point; drop the nth tick that would crowd it.
                const show =
                  i === last ||
                  (i % labelEvery === 0 && last - i >= labelEvery * 0.7);
                if (!show) return null;
                return (
                  <text
                    key={p.label}
                    x={x(i)}
                    y={CHART_H - 8}
                    textAnchor={
                      i === 0 ? "start" : i === last ? "end" : "middle"
                    }
                    className="axis"
                  >
                    {p.tick}
                  </text>
                );
              })}
              <g clipPath={`url(#${clipId})`}>
                <path
                  d={prevD}
                  fill="none"
                  stroke="var(--blk-chart-ghost)"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                  strokeLinecap="round"
                />
                <path d={areaD} fill={`url(#${gradId})`} />
                <path
                  d={curD}
                  fill="none"
                  stroke="var(--bjork-accent)"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
              {hover !== null && (
                <g>
                  <line
                    x1={x(hover)}
                    x2={x(hover)}
                    y1={PAD.top}
                    y2={PAD.top + innerH}
                    stroke="var(--bjork-border-strong)"
                  />
                  <circle
                    cx={x(hover)}
                    cy={y(points[hover].previous)}
                    r="3.5"
                    fill="var(--bjork-surface)"
                    stroke="var(--blk-chart-ghost)"
                    strokeWidth="1.5"
                  />
                  <circle
                    cx={x(hover)}
                    cy={y(points[hover].current)}
                    r="4.5"
                    fill="var(--bjork-accent)"
                    stroke="var(--bjork-surface)"
                    strokeWidth="2"
                  />
                </g>
              )}
            </svg>
          )}
          {active && (
            <div
              aria-hidden="true"
              className="tip"
              style={{ left: Math.min(w - 184, Math.max(6, tipFlip ? tipLeft - 188 : tipLeft + 12)) }}
            >
              <p className="tipdate">
                {active.label}
              </p>
              <dl className="tiplist">
                <div className="between">
                  <dt className="row">
                    <span className="sample" />
                    This period
                  </dt>
                  <dd className="mono">
                    {formatValue(active.current)}
                  </dd>
                </div>
                <div className="between">
                  <dt className="row">
                    <span className="sample ghost" />
                    Prior
                  </dt>
                  <dd className="mono muted">
                    {formatValue(active.previous)}
                  </dd>
                </div>
              </dl>
              <p
                className={delta>=0?"tipdelta":"tipdelta down"}
              >
                {!active.previous && active.current ? "New" : (delta >= 0 ? "+" : "−")+Math.abs(delta).toFixed(1)+"%"}
              </p>
            </div>
          )}
          <span className="sr-only" aria-live="polite">
            {active
              ? `${active.label}: ${formatValue(active.current)}, prior ${formatValue(active.previous)}`
              : ""}
          </span>
        </div>
      ) : (
        <div className="charttable">
          <table >
            <caption className="sr-only">
              {title}, {rangeLabel.toLowerCase()}
            </caption>
            <thead >
              <tr >
                <th scope="col" >
                  Period
                </th>
                <th scope="col" >
                  This period
                </th>
                <th scope="col" >
                  Prior
                </th>
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr
                  key={p.label}
                >
                  <th
                    scope="row"
                  >
                    {p.label}
                  </th>
                  <td className="mono">
                    {formatValue(p.current)}
                  </td>
                  <td className="mono muted">
                    {formatValue(p.previous)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
