// The Completed page: finished projects and tasks, with cancelled tasks kept apart.

import type { DataSet, ID, Project, Task } from "./types";

/** The day a project was marked done: from its history, or its due date when history has none. */
export function projectCompletedOn(project: Project, data: Pick<DataSet, "audit">): string | null {
  const marks = data.audit
    .filter((a) => a.entityType === "project" && a.entityId === project.id && a.field === "status" && a.newValue === "done")
    .map((a) => a.changedAt);
  const last = marks.sort().at(-1);
  return last ? last.slice(0, 10) : project.dueDate;
}

export interface CompletedFilter {
  q: string;
  /** Departments to include (a department and its sub-departments), or null for all. */
  departments: Set<ID> | null;
  /** Only work finished on or after this day ("YYYY-MM-DD"), or "" for any time. */
  since: string;
}

const finishedOn = (t: Task) => t.completedAt?.slice(0, 10) ?? "";
const newestFirst = (a: string, b: string) => b.localeCompare(a);

function taskMatches(t: Task, data: DataSet, f: CompletedFilter): boolean {
  const project = data.projects.find((p) => p.id === t.projectId);
  if (f.departments && !(project && f.departments.has(project.departmentId))) return false;
  if (f.since && finishedOn(t) && finishedOn(t) < f.since) return false;
  const words = f.q.trim().toLowerCase();
  return !words || `${t.title}\n${project?.title ?? ""}\n${t.cancelReason}`.toLowerCase().includes(words);
}

export function completedTasks(data: DataSet, f: CompletedFilter): Task[] {
  return data.tasks.filter((t) => t.status === "done" && taskMatches(t, data, f)).sort((a, b) => newestFirst(finishedOn(a), finishedOn(b)));
}

export function cancelledTasks(data: DataSet, f: CompletedFilter): Task[] {
  return data.tasks.filter((t) => t.status === "cancelled" && taskMatches(t, data, f)).sort((a, b) => newestFirst(finishedOn(a), finishedOn(b)));
}

export function completedProjects(data: DataSet, f: CompletedFilter): { project: Project; completedOn: string | null }[] {
  const words = f.q.trim().toLowerCase();
  return data.projects
    .filter((p) => p.status === "done")
    .filter((p) => !f.departments || f.departments.has(p.departmentId))
    .filter((p) => !words || p.title.toLowerCase().includes(words))
    .map((project) => ({ project, completedOn: projectCompletedOn(project, data) }))
    .filter((x) => !f.since || !x.completedOn || x.completedOn >= f.since)
    .sort((a, b) => newestFirst(a.completedOn ?? "", b.completedOn ?? ""));
}
