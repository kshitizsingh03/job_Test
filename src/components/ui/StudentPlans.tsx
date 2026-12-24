import { ArrowUpRight, Check } from "lucide-react";
import { countPlans, rosterPlans } from "../../../data/studentPlans.js";
import { fmt, type Student } from "./dashboard-data";

export function PlanBadge({ student }: { student: Student }) {
  return <span className="jr-plan-tag" data-plan={student.planId || "free"}>
    {student.planName || "Free"}
  </span>;
}

type Props = {
  students: Student[];
  batchName?: string;
  selected: string;
  home: boolean;
  choose: (plan: string) => void;
};

export function StudentPlans({students, batchName, selected, home, choose}: Props) {
  const counts = countPlans(students);
  const total = students.length;
  return (
    <section className="panel jr-plans" aria-label="Students by plan">
      <div className="between">
        <div>
          <h2>Students by plan</h2>
          <small>Current access · {batchName || "All batches"}</small>
        </div>
        <button type="button" className="jr-plans-all" onClick={() => choose("")}>
          {home ? "View all" : "All plans"} · {fmt(total)}
          {home ? <ArrowUpRight size={15}/> : !selected && <Check size={15}/>}
        </button>
      </div>
      <div className="jr-plan-grid">
        {rosterPlans.map(({id,name}) => {
          const active = selected === id;
          const count = counts[id];
          return (
            <button key={id} type="button" data-plan={id}
              aria-label={name + ", " + fmt(count) + (count===1?" student":" students")}
              aria-pressed={home ? undefined : active}
              onClick={() => choose(active ? "" : id)}>
              <span>{name}{active ? <Check size={15}/> : <ArrowUpRight size={15}/>}</span>
              <strong>{fmt(count)}</strong>
              <span className="jr-plan-bar" aria-hidden="true">
                <i style={{width:(total ? 100 * count / total : 0) + "%"}}/>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
