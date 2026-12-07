import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowUp, ArrowUpDown, Flag, Plus, Printer } from "lucide-react";
import { useStore } from "@/data/store";
import type { Task } from "@/domain/types";
import { STATUS_LABELS, TASK_KIND_LABELS, isClosed } from "@/domain/types";
import { blockedTaskIds, blockers } from "@/domain/dependencies";
import { departmentTree } from "@/domain/permissions";
import { dueFlag, inReview, REVIEW_PERIOD_LABELS, reviewWindow, type ReviewPeriod } from "@/domain/flags";
import { formatDate } from "@/domain/dates";
import { formatEffort } from "@/domain/tasks";
import { SubtaskMark } from "@/components/TaskDialog";
import { BlockedBadge, DateText, DepartmentSelect, DueFlag, Empty, PageHeader, PersonSelect, StatusBadge, deptName, money, personName } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { CompleteButton } from "@/components/CompleteButton";
import { TaskDialog } from "@/components/TaskDialog";

type SortKey = "title" | "project" | "department" | "owner" | "kind" | "startDate" | "dueDate" | "status" | "effortHours" | "estimatedCost" | "flag";

const FLAG_RANK = { overdue: 0, dueSoon: 1, blocked: 2, none: 3 };
const STATUS_RANK = { inProgress: 0, notStarted: 1, onHold: 2, done: 3, cancelled: 4 };

/** Open high-priority tasks first by due date; undated ones last. */
export function byDue(a: Task, b: Task): number {
  return (a.dueDate ?? "9999-12-31").localeCompare(b.dueDate ?? "9999-12-31") || a.title.localeCompare(b.title);
}

/**
 * The shared list for daily meetings and monthly, quarterly, and yearly reviews. Sort by any
 * column. Overdue and due-this-week work is flagged and always included. High-priority work
 * has its own table on top. Done and cancelled work is on the Completed page.
 */
export default function TasksPage() {
  const { data, today, me, repo } = useStore();
  const [adding, setAdding] = useState(false);
  const [period, setPeriod] = useState<ReviewPeriod>("daily");
  const [dept, setDept] = useState<string | null>(null);
  const [owner, setOwner] = useState<string | null>(null);
  const [flagOnly, setFlagOnly] = useState(false);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "flag", dir: 1 });

  const blocked = useMemo(() => blockedTaskIds(data.tasks, data.dependencies), [data]);
  const project = (t: Task) => data.projects.find((p) => p.id === t.projectId);
  const flagOf = (t: Task): keyof typeof FLAG_RANK => dueFlag(t.dueDate, t.status, today) ?? (blocked.has(t.id) ? "blocked" : "none");

  const rows = useMemo(() => {
    const depts = dept ? departmentTree(dept, data.departments) : null;
    const value = (t: Task, k: SortKey): string | number => {
      switch (k) {
        case "project": return project(t)?.title ?? "";
        case "department": return deptName(data, project(t)?.departmentId);
        case "owner": return personName(data, t.ownerId);
        case "flag": return FLAG_RANK[flagOf(t)] * 1e9 + Number((t.dueDate ?? "9999-12-31").replace(/-/g, ""));
        case "status": return STATUS_RANK[t.status];
        case "startDate": case "dueDate": return t[k] ?? "9999";
        case "effortHours": case "estimatedCost": return t[k];
        default: return String(t[k]);
      }
    };
    return data.tasks
      .filter((t) => !isClosed(t.status) && !t.highPriority)
      .filter((t) => inReview(t, period, today))
      .filter((t) => !depts || depts.has(project(t)?.departmentId ?? ""))
      .filter((t) => !owner || t.ownerId === owner)
      .filter((t) => !flagOnly || flagOf(t) !== "none")
      .sort((a, b) => {
        const va = value(a, sort.key);
        const vb = value(b, sort.key);
        const c = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb));
        return c * sort.dir || (a.dueDate ?? "").localeCompare(b.dueDate ?? "");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, period, dept, owner, flagOnly, sort, today, blocked]);

  // High priority: every open one that matches the department and person filters, whatever the period.
  const high = useMemo(() => {
    const depts = dept ? departmentTree(dept, data.departments) : null;
    return data.tasks
      .filter((t) => t.highPriority && !isClosed(t.status))
      .filter((t) => !depts || depts.has(project(t)?.departmentId ?? ""))
      .filter((t) => !owner || t.ownerId === owner)
      .sort(byDue);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, dept, owner]);
  const canAddTo = me ? data.projects.filter((p) => !isClosed(p.status) && repo.canEdit(p)) : [];
  const startProject = canAddTo.find((p) => p.ownerId === me?.id) ?? null;

  const w = reviewWindow(period, today);
  const counts = {
    overdue: rows.filter((t) => flagOf(t) === "overdue").length,
    soon: rows.filter((t) => flagOf(t) === "dueSoon").length,
    blocked: rows.filter((t) => blocked.has(t.id)).length,
  };

  const Header = ({ k, children, className, sortable = true }: { k: SortKey; children: React.ReactNode; className?: string; sortable?: boolean }) => sortable ? (
    <TH className={className}>
      <button
        className="inline-flex items-center gap-1 uppercase hover:text-foreground"
        onClick={() => setSort((s) => ({ key: k, dir: s.key === k ? (s.dir === 1 ? -1 : 1) : 1 }))}
      >
        {children}
        {sort.key === k ? (sort.dir === 1 ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />) : <ArrowUpDown className="h-3 w-3 opacity-40" />}
      </button>
    </TH>
  ) : <TH className={className}>{children}</TH>;

  const head = (sortable: boolean) => (
    <THead>
      <TR>
        <Header sortable={sortable} k="flag">Flag</Header>
        <Header sortable={sortable} k="title">Task</Header>
        <Header sortable={sortable} k="project" className="hidden md:table-cell">Project</Header>
        <Header sortable={sortable} k="department" className="hidden md:table-cell">Department</Header>
        <Header sortable={sortable} k="owner" className="hidden md:table-cell">Owner</Header>
        <Header sortable={sortable} k="kind" className="hidden md:table-cell">Type</Header>
        <Header sortable={sortable} k="startDate" className="hidden md:table-cell">Start</Header>
        <Header sortable={sortable} k="dueDate">Due</Header>
        <Header sortable={sortable} k="status">Status</Header>
        <Header sortable={sortable} k="effortHours" className="hidden text-right md:table-cell">Effort</Header>
        <Header sortable={sortable} k="estimatedCost" className="hidden text-right md:table-cell">Cost</Header>
      </TR>
    </THead>
  );

  return (
    <>
      <PageHeader
        title="Task list"
        description="For daily meetings and monthly, quarterly, and yearly reviews. Click any column to sort."
        actions={
          <>
            {canAddTo.length > 0 && <Button className="print:hidden" onClick={() => setAdding(true)}><Plus />New task</Button>}
            <Button variant="outline" className="print:hidden" onClick={() => window.print()}><Printer />Print</Button>
          </>
        }
      />
      {adding && me && (
        <TaskDialog open chooseProject canEdit projectId={startProject?.id ?? ""} ownerId={me.id} onClose={() => setAdding(false)} />
      )}

      <div className="mb-3 flex flex-wrap gap-1 rounded-lg bg-muted p-1 print:hidden">
        {(Object.keys(REVIEW_PERIOD_LABELS) as ReviewPeriod[]).map((p) => (
          <button key={p} onClick={() => setPeriod(p)} className={cn("rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground", period === p && "bg-card text-foreground shadow")}>
            {REVIEW_PERIOD_LABELS[p]}
          </button>
        ))}
      </div>

      <div className="mb-4 grid gap-2 sm:grid-cols-3 print:hidden">
        <DepartmentSelect departments={data.departments} value={dept} onChange={setDept} allowEmpty />
        <PersonSelect people={data.people} value={owner} onChange={setOwner} allowEmpty emptyLabel="Everyone" />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={flagOnly} onChange={(e) => setFlagOnly(e.target.checked)} /> Only flagged (overdue, due this week, blocked)
        </label>
      </div>

      <p className="mb-3 text-sm text-muted-foreground">
        {w ? `${formatDate(w.from)} to ${formatDate(w.to)}, plus anything overdue. ` : "All tasks. "}
        <span className="font-medium text-red-700">{counts.overdue} overdue</span> · <span className="font-medium text-amber-800">{counts.soon} due this week</span> · {counts.blocked} blocked · {rows.length} total
      </p>

      {high.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 flex items-center gap-1.5 text-base font-semibold text-red-800"><Flag className="h-4 w-4" />High priority ({high.length})</h2>
          <Table>
            {head(false)}
            <TBody>{high.map(row)}</TBody>
          </Table>
        </section>
      )}

      {high.length > 0 && <h2 className="mb-2 text-base font-semibold">Everything else</h2>}
      {rows.length === 0 ? <Empty>Nothing in this period.</Empty> : (
        <Table>
          {head(true)}
          <TBody>{rows.map(row)}</TBody>
        </Table>
      )}
    </>
  );

  function row(t: Task) {
    const f = flagOf(t);
    return (
      <TR key={t.id} className={cn(f === "overdue" && "bg-red-50/60", f === "dueSoon" && "bg-amber-50/60")}>
        <TD>
          <div className="flex flex-col items-start gap-1">
            <DueFlag dueDate={t.dueDate} status={t.status} today={today} />
            {blocked.has(t.id) && <BlockedBadge waitingOn={blockers(t, data.tasks, data.dependencies).map((b) => b.title)} />}
          </div>
        </TD>
        <TD className="max-w-xs font-medium md:min-w-[12rem]">
          <Link to={`/projects/${t.projectId}?task=${t.id}`} className="hover:underline">{t.parentTaskId && <SubtaskMark />}{t.title}</Link>
          {t.parentTaskId && <div className="whitespace-normal text-xs font-normal text-muted-foreground">Subtask of {data.tasks.find((x) => x.id === t.parentTaskId)?.title}</div>}
          <div className="whitespace-normal text-xs font-normal text-muted-foreground md:hidden">
            {[project(t)?.title, personName(data, t.ownerId)].filter(Boolean).join(" · ")}
          </div>
        </TD>
        <TD className="hidden max-w-[12rem] truncate md:table-cell"><Link to={`/projects/${t.projectId}`} className="hover:underline">{project(t)?.title}</Link></TD>
        <TD className="hidden whitespace-nowrap md:table-cell">{deptName(data, project(t)?.departmentId)}</TD>
        <TD className="hidden whitespace-nowrap md:table-cell">{personName(data, t.ownerId)}</TD>
        <TD className="hidden md:table-cell">{TASK_KIND_LABELS[t.kind]}</TD>
        <TD className="hidden whitespace-nowrap md:table-cell">{t.startDate ? formatDate(t.startDate) : ""}</TD>
        <TD className="whitespace-nowrap"><DateText date={t.dueDate} status={t.status} today={today} /></TD>
        <TD title={STATUS_LABELS[t.status]}>
          <div className="flex flex-col items-start gap-1.5">
            <StatusBadge status={t.status} />
            <CompleteButton task={t} />
          </div>
        </TD>
        <TD className="hidden whitespace-nowrap text-right md:table-cell">{formatEffort(t.effortHours)}</TD>
        <TD className="hidden text-right md:table-cell">{t.estimatedCost ? money(t.estimatedCost) : ""}</TD>
      </TR>
    );
  }
}
