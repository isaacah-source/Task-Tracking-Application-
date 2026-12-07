import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Search, Undo2 } from "lucide-react";
import { useStore } from "@/data/store";
import type { Task } from "@/domain/types";
import { departmentTree } from "@/domain/permissions";
import { addDays, formatDate } from "@/domain/dates";
import { cancelledTasks, completedProjects, completedTasks, type CompletedFilter } from "@/domain/completed";
import { DepartmentSelect, Empty, PageHeader, deptName, personName } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const SINCE = { "30": "Last 30 days", "90": "Last 90 days", "365": "Last 12 months", "": "Any time" } as const;

/**
 * Where finished work goes: completed tasks, completed projects, and cancelled tasks (kept apart,
 * with the reason given). Anything can be reopened by someone who can change its project.
 */
export default function CompletedPage() {
  const { data, repo, run, today } = useStore();
  const [q, setQ] = useState("");
  const [dept, setDept] = useState<string | null>(null);
  const [since, setSince] = useState<keyof typeof SINCE>("90");

  const f: CompletedFilter = useMemo(
    () => ({ q, departments: dept ? departmentTree(dept, data.departments) : null, since: since ? addDays(today, -Number(since)) : "" }),
    [q, dept, since, today, data.departments],
  );
  const done = useMemo(() => completedTasks(data, f), [data, f]);
  const projects = useMemo(() => completedProjects(data, f), [data, f]);
  const cancelled = useMemo(() => cancelledTasks(data, f), [data, f]);

  const project = (t: Task) => data.projects.find((p) => p.id === t.projectId);
  const canReopen = (t: Task) => {
    const p = project(t);
    return !!p && repo.canEdit(p);
  };
  const reopen = (t: Task) => run(() => repo.updateTask(t.id, { status: "notStarted" }).then(() => undefined), `Reopened "${t.title}"`);
  const finished = (t: Task) => (t.completedAt ? formatDate(t.completedAt.slice(0, 10)) : "");

  const taskCells = (t: Task) => (
    <>
      <TD className="max-w-xs">
        <Link to={`/projects/${t.projectId}?task=${t.id}`} className="font-medium hover:underline">{t.title}</Link>
        <div className="text-xs text-muted-foreground md:hidden">{project(t)?.title}</div>
      </TD>
      <TD className="hidden max-w-[14rem] md:table-cell"><Link to={`/projects/${t.projectId}`} className="hover:underline">{project(t)?.title}</Link></TD>
      <TD className="hidden whitespace-nowrap md:table-cell">{personName(data, t.ownerId)}</TD>
      <TD className="whitespace-nowrap">{finished(t)}</TD>
    </>
  );
  const reopenCell = (t: Task) => (
    <TD>{canReopen(t) && <Button size="sm" variant="outline" onClick={() => reopen(t)}><Undo2 />Reopen</Button>}</TD>
  );

  return (
    <>
      <PageHeader title="Completed" description="Finished projects and tasks. Cancelled tasks are listed separately with the reason they were cancelled." />
      <div className="mb-4 grid gap-2 sm:grid-cols-3">
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input className="pl-8" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <DepartmentSelect departments={data.departments} value={dept} onChange={setDept} allowEmpty />
        <Select value={since} onChange={(e) => setSince(e.target.value as keyof typeof SINCE)} aria-label="Finished">
          {Object.entries(SINCE).map(([k, l]) => <option key={k} value={k}>Finished: {l}</option>)}
        </Select>
      </div>

      <Tabs defaultValue="tasks">
        <TabsList>
          <TabsTrigger value="tasks">Tasks ({done.length})</TabsTrigger>
          <TabsTrigger value="projects">Projects ({projects.length})</TabsTrigger>
          <TabsTrigger value="cancelled">Cancelled ({cancelled.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="tasks">
          {done.length === 0 ? <Empty>No completed tasks match.</Empty> : (
            <Table>
              <THead><TR><TH>Task</TH><TH className="hidden md:table-cell">Project</TH><TH className="hidden md:table-cell">Owner</TH><TH>Done</TH><TH></TH></TR></THead>
              <TBody>{done.map((t) => <TR key={t.id}>{taskCells(t)}{reopenCell(t)}</TR>)}</TBody>
            </Table>
          )}
        </TabsContent>

        <TabsContent value="projects">
          {projects.length === 0 ? <Empty>No completed projects match.</Empty> : (
            <Table>
              <THead><TR><TH>Project</TH><TH className="hidden md:table-cell">Line of effort</TH><TH className="hidden md:table-cell">Department</TH><TH className="hidden md:table-cell">Owner</TH><TH>Completed</TH><TH></TH></TR></THead>
              <TBody>
                {projects.map(({ project: p, completedOn }) => (
                  <TR key={p.id}>
                    <TD className="max-w-xs"><Link to={`/projects/${p.id}`} className="font-medium hover:underline">{p.title}</Link></TD>
                    <TD className="hidden md:table-cell">{data.linesOfEffort.find((l) => l.id === p.lineOfEffortId)?.name}</TD>
                    <TD className="hidden whitespace-nowrap md:table-cell">{deptName(data, p.departmentId)}</TD>
                    <TD className="hidden whitespace-nowrap md:table-cell">{personName(data, p.ownerId)}</TD>
                    <TD className="whitespace-nowrap">{completedOn ? formatDate(completedOn) : ""}</TD>
                    <TD>
                      {repo.canEdit(p) && (
                        <Button size="sm" variant="outline" onClick={() => run(() => repo.updateProject(p.id, { status: "inProgress" }), `Reopened "${p.title}"`)}>
                          <Undo2 />Reopen
                        </Button>
                      )}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </TabsContent>

        <TabsContent value="cancelled">
          {cancelled.length === 0 ? <Empty>No cancelled tasks match.</Empty> : (
            <Table>
              <THead><TR><TH>Task</TH><TH className="hidden md:table-cell">Project</TH><TH className="hidden md:table-cell">Owner</TH><TH>Cancelled</TH><TH>Why</TH><TH></TH></TR></THead>
              <TBody>
                {cancelled.map((t) => (
                  <TR key={t.id}>
                    {taskCells(t)}
                    <TD className="min-w-[12rem] max-w-md whitespace-normal text-sm">{t.cancelReason}</TD>
                    {reopenCell(t)}
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </TabsContent>
      </Tabs>
    </>
  );
}
