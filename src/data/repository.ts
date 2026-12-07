// Every change the app makes goes through here. The repository checks permissions and the
// business rules (date changes need a reason, dependencies keep their order, stages hand
// off in sequence), writes to the backend, and records the change in the audit log.
// It keeps a write-through copy of the data so rules always check the latest state.

import type {
  AuditEntry, DeletionEntry, Idea, DataSet, Department, ID, LineOfEffort, MeetingNote, Membership, MembershipStatus, OutputType, Person,
  Project, RelationshipLink, Row, Stage, Status, TableName, Task,
} from "@/domain/types";
import { emptyDataSet, isClosed, STATUS_LABELS } from "@/domain/types";
import type { Backend, NewRow } from "./backend";
import { canDeleteInDepartment, canEditProject, canManageLinesOfEffort, canSeeMeeting, canWrite, isAdmin, wouldLoopReporting } from "@/domain/permissions";
import { cascadeShift, dependencyProblems, linkedSchedule, orderingProblems, predecessorIds as predecessorsOf, successorIds, topoOrder } from "@/domain/dependencies";
import { completeStage, stagesTriggeredBy, stagesFor } from "@/domain/transitions";
import { daysBetween, formatShort, isIsoDate } from "@/domain/dates";
import { roundEffort, subtasksOf } from "@/domain/tasks";

/** A change broke a rule. `problems` are shown to the person as a list. */
export class RuleError extends Error {
  constructor(public problems: string[]) {
    super(problems.join(" "));
  }
}

/** A date changed without a reason. The UI catches this and asks for one. */
export class ReasonRequiredError extends Error {
  constructor(public fields: string[]) {
    super("Please say why the date is changing. The reason is saved with the change for future planning.");
  }
}

export class PermissionError extends Error {
  constructor(message = "You do not have permission to make this change.") {
    super(message);
  }
}

const DATE_FIELDS = new Set(["startDate", "dueDate"]);
const FIELD_LABELS: Record<string, string> = {
  startDate: "Start date", dueDate: "Due date", ownerId: "Owner", departmentId: "Department",
  plannedBudget: "Planned budget", actualSpend: "Actual spend", status: "Status", title: "Title",
  milestone: "Milestone", operationalDetails: "Operational details",
  outputTypeIds: "Output types", effortHours: "Effort (hours)", estimatedCost: "Estimated cost",
  kind: "Type", notes: "Notes",
};
export const fieldLabel = (f: string) => FIELD_LABELS[f] ?? f;

export type ProjectInput = Omit<Project, "id" | "createdAt" | "createdById">;
type TeamsField = "teamsMeetingId" | "teamsJoinUrl" | "transcript";

/** History note for a project started from a meeting note; also how the note finds it again. */
export function meetingOrigin(m: Pick<MeetingNote, "id" | "title" | "date">): string {
  return `Created in meeting "${m.title}" on ${m.date} (meeting #${m.id})`;
}

export type TaskInput = Omit<Task, "id" | "completedAt" | "sourceMeetingId" | "parentTaskId" | "durationDays" | "highPriority" | "cancelReason"> & {
  sourceMeetingId?: ID | null; parentTaskId?: ID | null; durationDays?: number; highPriority?: boolean; cancelReason?: string;
};
export type StageInput = Pick<Stage, "name" | "ownerId" | "departmentId"> & Partial<Pick<Stage, "handoffNote" | "handoffDate" | "handoffTaskId">>;

function stringify(v: unknown): string {
  if (v == null) return "";
  if (Array.isArray(v)) return v.join(", ");
  return String(v);
}

/** Days to complete: a whole number, never negative. */
function wholeDays(n: number | undefined): number {
  return n && Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

type Change =
  | { kind: "create"; table: TableName; id: ID }
  | { kind: "update"; table: TableName; id: ID; before: Record<string, unknown>; after: Record<string, unknown> }
  | { kind: "remove"; table: TableName; id: ID };
interface UndoableAction {
  label: string;
  at: string;
  changes: Change[];
}
/** History lists: kept as written, never undone. */
const LOG_TABLES = new Set<TableName>(["audit", "budgetChanges", "deletions"]);
const TABLE_NOUNS: Partial<Record<TableName, string>> = {
  tasks: "task", projects: "project", ideas: "idea", meetings: "meeting note", dependencies: "task link", memberships: "invitation",
  stages: "stage", projectLinks: "project link", relationshipLinks: "relationship link", departments: "department", people: "person",
  outputTypes: "output type", linesOfEffort: "line of effort",
};

function changedKeys<T extends object>(before: T, patch: Partial<T>): (keyof T & string)[] {
  return (Object.keys(patch) as (keyof T & string)[]).filter((k) => stringify(before[k]) !== stringify(patch[k]));
}

export class Repository {
  data: DataSet = emptyDataSet();

  constructor(
    private backend: Backend,
    public me: Person | null,
    /** Sign-in email, kept on audit entries even before the person is in the People list. */
    public myEmail: string,
    private now: () => Date = () => new Date(),
  ) {}

  get backendKind() {
    return this.backend.kind;
  }

  async refresh(): Promise<DataSet> {
    this.data = await this.backend.load();
    if (this.me) this.me = this.data.people.find((p) => p.id === this.me!.id) ?? this.me;
    return this.data;
  }

  private nowIso() {
    return this.now().toISOString();
  }

  // ---- Undo ----
  //
  // Each person action (one store.run) is journaled: rows it added and the old values of rows
  // it changed. "Undo last action" removes what it added and puts changed fields back. Log
  // lists (audit, budget, deletion) are history and are never undone. An action that deleted
  // something cannot be undone here; the deletion log keeps a copy.

  private journal: Change[] | null = null;
  private undoStack: UndoableAction[] = [];

  /** Called by the store before an action runs. A nested call joins the outer action. */
  startAction(): void {
    if (!this.journal) this.journal = [];
  }

  /** Called by the store after an action, whether or not it finished. */
  finishAction(undoable = true): void {
    const changes = this.journal ?? [];
    this.journal = null;
    if (!undoable || !changes.some((c) => !LOG_TABLES.has(c.table))) return;
    this.undoStack.push({ label: this.describe(changes), at: this.nowIso(), changes });
    if (this.undoStack.length > 20) this.undoStack.shift();
  }

  /** What "Undo" would reverse, or null when there is nothing. `blocked` says why it cannot. */
  lastAction(): { label: string; blocked: string | null } | null {
    const a = this.undoStack.at(-1);
    if (!a) return null;
    const deleted = a.changes.some((c) => c.kind === "remove" && !LOG_TABLES.has(c.table));
    return { label: a.label, blocked: deleted ? "A deletion can't be undone here. The admin deletion log keeps a copy." : null };
  }

  /**
   * Reverses the last action. Returns what was undone and how many fields were left alone
   * because someone changed them since.
   */
  async undoLast(): Promise<{ label: string; skipped: number }> {
    const last = this.lastAction();
    if (!last) throw new RuleError(["There is nothing to undo."]);
    if (last.blocked) throw new RuleError([last.blocked]);
    const action = this.undoStack.pop()!;
    let skipped = 0;
    for (const c of [...action.changes].reverse()) {
      if (LOG_TABLES.has(c.table)) continue;
      const rows = this.data[c.table] as { id: ID }[];
      const cur = rows.find((r) => r.id === c.id) as Record<string, unknown> | undefined;
      if (c.kind === "create") {
        if (cur) {
          await this.backend.remove(c.table, c.id);
          rows.splice(rows.indexOf(cur as { id: ID }), 1);
        }
        continue;
      }
      if (c.kind !== "update" || !cur) continue;
      // Put back only fields still holding what this action wrote.
      const back = Object.fromEntries(Object.keys(c.before).filter((k) => stringify(cur[k]) === stringify(c.after[k])).map((k) => [k, c.before[k]]));
      skipped += Object.keys(c.before).length - Object.keys(back).length;
      if (!Object.keys(back).length) continue;
      await this.backend.update(c.table, c.id, back);
      const i = rows.indexOf(cur as { id: ID });
      rows[i] = { ...cur, ...back } as { id: ID };
      if (c.table === "tasks" || c.table === "projects") {
        const projectId = c.table === "projects" ? c.id : String(cur.projectId ?? "");
        for (const k of Object.keys(back)) {
          await this.log(c.table === "tasks" ? "task" : "project", c.id, projectId || null, k, c.after[k], back[k], `Undo: ${action.label}`);
        }
      }
    }
    return { label: action.label, skipped };
  }

  private describe(changes: Change[]): string {
    const first = changes.find((c) => !LOG_TABLES.has(c.table) && c.kind !== "remove") ?? changes.find((c) => !LOG_TABLES.has(c.table))!;
    const row = (this.data[first.table] as { id: ID }[]).find((r) => r.id === first.id) as Record<string, unknown> | undefined;
    const name = String(row?.title ?? row?.name ?? "");
    const noun = TABLE_NOUNS[first.table] ?? "item";
    const what = name ? `${noun} "${name}"` : noun;
    if (first.kind === "create") return `Add ${what}`;
    if (first.kind === "remove") return `Delete ${what}`;
    const status = first.after.status as Status | undefined;
    if (status && (first.table === "tasks" || first.table === "projects")) return `Mark ${what} ${STATUS_LABELS[status].toLowerCase()}`;
    return `Change ${what}`;
  }

  // ---- Write-through helpers ----

  private async create<K extends TableName>(table: K, row: NewRow<K>): Promise<Row<K>> {
    const created = await this.backend.create(table, row);
    (this.data[table] as Row<K>[]).push(created);
    this.journal?.push({ kind: "create", table, id: created.id });
    return created;
  }

  private async update<K extends TableName>(table: K, id: ID, patch: Partial<Row<K>>): Promise<void> {
    if (!Object.keys(patch).length) return;
    const rows = this.data[table] as Row<K>[];
    const prior = rows.find((r) => r.id === id) as Record<string, unknown> | undefined;
    await this.backend.update(table, id, patch);
    const i = rows.findIndex((r) => r.id === id);
    if (i >= 0) rows[i] = { ...rows[i], ...patch };
    if (this.journal && prior) {
      const keys = Object.keys(patch);
      this.journal.push({
        kind: "update", table, id,
        before: Object.fromEntries(keys.map((k) => [k, prior[k]])),
        after: Object.fromEntries(keys.map((k) => [k, (patch as Record<string, unknown>)[k]])),
      });
    }
  }

  private async remove(table: TableName, id: ID): Promise<void> {
    this.journal?.push({ kind: "remove", table, id });
    await this.backend.remove(table, id);
    const rows = this.data[table] as { id: ID }[];
    const i = rows.findIndex((r) => r.id === id);
    if (i >= 0) rows.splice(i, 1);
  }

  private async log(
    entityType: AuditEntry["entityType"], entityId: ID, projectId: ID | null, field: string,
    oldValue: unknown, newValue: unknown, reason = "",
  ) {
    await this.create("audit", {
      entityType, entityId, projectId, field, oldValue: stringify(oldValue), newValue: stringify(newValue),
      reason, changedById: this.me?.id ?? null, changedByEmail: this.me?.email ?? this.myEmail, changedAt: this.nowIso(),
    });
  }

  // ---- Lookups and permission checks ----

  project(id: ID): Project {
    const p = this.data.projects.find((x) => x.id === id);
    if (!p) throw new RuleError(["That project no longer exists. Someone may have deleted it."]);
    return p;
  }

  task(id: ID): Task {
    const t = this.data.tasks.find((x) => x.id === id);
    if (!t) throw new RuleError(["That task no longer exists. Someone may have deleted it."]);
    return t;
  }

  canEdit(project: Project): boolean {
    return canEditProject(this.me, project, this.data);
  }

  private requireEdit(project: Project) {
    if (!this.canEdit(project)) throw new PermissionError("Only the project owner, its members, its department owner, or an admin can change this project.");
  }

  private requireWrite() {
    if (!canWrite(this.me)) throw new PermissionError("Your account is view-only.");
  }

  /** Deleting in a project: admins, and the Department Task Lead for its department. */
  canDelete(project: Project): boolean {
    return canDeleteInDepartment(this.me, project.departmentId, this.data.departments);
  }

  private requireDelete(project: Project) {
    if (!this.canDelete(project)) {
      throw new PermissionError("Only an admin or this department's Department Task Lead can delete. You can mark the item done or on hold instead.");
    }
  }

  /**
   * Writes one entry to the admin-only deletion log. Runs before anything is removed, so a
   * deletion that cannot be logged does not happen.
   */
  private async logDeletion(
    entityType: DeletionEntry["entityType"], entityId: ID, summary: string, projectId: ID | null, departmentId: ID | null, snapshot: unknown,
  ) {
    let json = JSON.stringify(snapshot);
    // SharePoint's long text columns hold about 63,000 characters.
    if (json.length > 60_000) json = `${json.slice(0, 60_000)}...(cut off)`;
    await this.create("deletions", {
      entityType, entityId, summary, projectId, departmentId, snapshot: json,
      deletedById: this.me?.id ?? null, deletedByEmail: this.me?.email ?? this.myEmail, deletedAt: this.nowIso(),
    });
  }

  /** The deletion log, newest first. Admins only. */
  async loadDeletions(): Promise<DeletionEntry[]> {
    this.requireAdmin();
    this.data.deletions = (await this.backend.loadTable("deletions")).sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
    return this.data.deletions;
  }

  private requireAdmin() {
    if (!isAdmin(this.me)) throw new PermissionError("Only admins can change this.");
  }

  private checkDates(rec: { startDate: string | null; dueDate: string | null }) {
    const problems: string[] = [];
    for (const f of ["startDate", "dueDate"] as const) {
      if (rec[f] != null && !isIsoDate(rec[f])) problems.push(`${fieldLabel(f)} is not a valid date.`);
    }
    if (rec.startDate && rec.dueDate && rec.startDate > rec.dueDate) problems.push("The start date is after the due date.");
    if (problems.length) throw new RuleError(problems);
  }

  // ---- Projects ----

  /** `origin` is saved as the reason on the "created" history entry (see meetingOrigin). */
  async createProject(input: ProjectInput, stages: StageInput[] = [], origin = ""): Promise<Project> {
    this.requireWrite();
    const problems: string[] = [];
    if (!input.title.trim()) problems.push("Give the project a name.");
    if (!this.data.linesOfEffort.some((l) => l.id === input.lineOfEffortId)) problems.push("Choose a line of effort.");
    if (!this.data.departments.some((d) => d.id === input.departmentId)) problems.push("Choose a department.");
    if (!this.data.people.some((p) => p.id === input.ownerId)) problems.push("Choose an owner.");
    if (problems.length) throw new RuleError(problems);
    this.checkDates(input);
    const project = await this.create("projects", {
      ...input, title: input.title.trim(), createdAt: this.nowIso(), createdById: this.me?.id ?? null,
    });
    await this.log("project", project.id, project.id, "created", "", project.title, origin);
    for (const s of stages) await this.addStage(project.id, s);
    return project;
  }

  /**
   * Saves project changes. A change to the start or due date needs `reason`; without one
   * this throws ReasonRequiredError. Budget changes go to the budget log with the reason.
   */
  async updateProject(id: ID, patch: Partial<ProjectInput>, reason = ""): Promise<void> {
    const before = this.project(id);
    this.requireEdit(before);
    const keys = changedKeys(before, patch);
    if (!keys.length) return;
    const dateKeys = keys.filter((k) => DATE_FIELDS.has(k));
    if (dateKeys.length && !reason.trim()) throw new ReasonRequiredError(dateKeys);
    if ("title" in patch && !patch.title?.trim()) throw new RuleError(["The project needs a name."]);
    if (patch.status === "cancelled") throw new RuleError(["Projects are completed, not cancelled. Cancel its tasks one by one instead."]);
    if ("lineOfEffortId" in patch && !this.data.linesOfEffort.some((l) => l.id === patch.lineOfEffortId)) {
      throw new RuleError(["Choose a line of effort for this project."]);
    }
    this.checkDates({ ...before, ...patch });
    const changes = Object.fromEntries(keys.map((k) => [k, patch[k]])) as Partial<Project>;
    await this.update("projects", id, changes);
    for (const k of keys) {
      await this.log("project", id, id, k, before[k], patch[k], DATE_FIELDS.has(k) || k.endsWith("Budget") || k === "actualSpend" ? reason.trim() : "");
      if (k === "plannedBudget" || k === "actualSpend") {
        await this.create("budgetChanges", {
          projectId: id, field: k === "plannedBudget" ? "planned" : "actual", oldValue: before[k], newValue: Number(patch[k]) || 0,
          reason: reason.trim(), changedById: this.me?.id ?? null, changedByEmail: this.me?.email ?? this.myEmail, changedAt: this.nowIso(),
        });
      }
    }
  }

  async deleteProject(id: ID): Promise<void> {
    const p = this.project(id);
    this.requireDelete(p);
    const tasks = this.data.tasks.filter((x) => x.projectId === id);
    const taskIds = new Set(tasks.map((t) => t.id));
    const stages = this.data.stages.filter((x) => x.projectId === id);
    const memberships = this.data.memberships.filter((x) => (x.targetType === "project" && x.targetId === id) || (x.targetType === "task" && taskIds.has(x.targetId)));
    const links = this.data.projectLinks.filter((x) => x.fromProjectId === id || x.toProjectId === id);
    const relationships = this.data.relationshipLinks.filter((x) => x.projectId === id);
    const dependencies = this.data.dependencies.filter((d) => taskIds.has(d.predecessorId) || taskIds.has(d.successorId));
    await this.logDeletion(
      "project", id, `Project "${p.title}" with ${tasks.length} task${tasks.length === 1 ? "" : "s"}`, id, p.departmentId,
      { project: p, tasks, dependencies, stages, memberships, links, relationships },
    );
    for (const t of tasks) await this.removeTaskRecords(t.id);
    for (const s of stages) await this.remove("stages", s.id);
    for (const m of this.data.memberships.filter((x) => x.targetType === "project" && x.targetId === id)) await this.remove("memberships", m.id);
    for (const l of links) await this.remove("projectLinks", l.id);
    for (const r of relationships) await this.remove("relationshipLinks", r.id);
    await this.remove("projects", id);
  }

  // ---- Tasks ----

  async createTask(input: TaskInput, predecessorIds: ID[] = []): Promise<Task> {
    const parentTaskId = input.parentTaskId ?? null;
    // A subtask always lives in its parent's project.
    if (parentTaskId) input = { ...input, projectId: this.checkParent(parentTaskId, null).projectId };
    input = { ...input, effortHours: roundEffort(input.effortHours), durationDays: wholeDays(input.durationDays) };
    const project = this.project(input.projectId);
    this.requireEdit(project);
    if (!input.title.trim()) throw new RuleError(["Give the task a name."]);
    if (input.status === "cancelled") throw new RuleError(["A new task cannot start out cancelled."]);
    // Check ordering as if the links already existed.
    let draft: Task = {
      ...input, id: "__new__", title: input.title.trim(), sourceMeetingId: input.sourceMeetingId ?? null, parentTaskId,
      durationDays: input.durationDays ?? 0, highPriority: !!input.highPriority, cancelReason: "", completedAt: null,
    };
    const draftDeps = predecessorIds.map((p, i) => ({ id: `__d${i}`, predecessorId: p, successorId: "__new__" }));
    // A task that waits on others starts when they are done.
    const sched = linkedSchedule(draft, this.data.tasks, [...this.data.dependencies, ...draftDeps]);
    if (sched) {
      draft = { ...draft, ...sched };
      input = { ...input, ...sched };
    }
    this.checkDates(input);
    const problems = orderingProblems(draft, this.data.tasks, [...this.data.dependencies, ...draftDeps]).map((x) => x.message);
    if (problems.length) throw new RuleError(problems);
    const task = await this.create("tasks", {
      ...input, title: input.title.trim(), sourceMeetingId: input.sourceMeetingId ?? null, parentTaskId, durationDays: input.durationDays ?? 0,
      highPriority: !!input.highPriority, cancelReason: "", completedAt: input.status === "done" ? this.nowIso() : null,
    });
    await this.log("task", task.id, task.projectId, "created", "", task.title);
    for (const p of predecessorIds) await this.create("dependencies", { predecessorId: p, successorId: task.id });
    await this.handOffAfter(task);
    return task;
  }

  /**
   * Saves task changes. Date changes need `reason`, except on a task that waits on others:
   * its dates follow those tasks and its days-to-complete estimate. Status and date changes
   * must respect the task's dependencies; otherwise this throws RuleError with the reasons.
   * Tasks waiting on this one move with it.
   */
  async updateTask(id: ID, patch: Partial<Omit<Task, "id">>, reason = ""): Promise<{ handedOff: Stage[] }> {
    const before = this.task(id);
    this.requireEdit(this.project(before.projectId));
    if (patch.effortHours !== undefined) patch = { ...patch, effortHours: roundEffort(patch.effortHours) };
    if (patch.durationDays !== undefined) patch = { ...patch, durationDays: wholeDays(patch.durationDays) };
    const follows = linkedSchedule({ ...before, ...patch }, this.data.tasks, this.data.dependencies);
    // On a task that starts when others finish, a new due date sets how long it takes.
    if (follows && patch.dueDate && patch.dueDate !== before.dueDate) {
      if (patch.dueDate < follows.startDate) {
        throw new RuleError([`"${before.title}" can only start ${formatShort(follows.startDate)}, after the work it waits on, so it cannot be due before then.`]);
      }
      patch = { ...patch, durationDays: daysBetween(follows.startDate, patch.dueDate) };
    }
    const sched = linkedSchedule({ ...before, ...patch }, this.data.tasks, this.data.dependencies);
    if (sched) patch = { ...patch, ...sched };
    if (patch.parentTaskId && patch.parentTaskId !== before.parentTaskId) {
      if (this.checkParent(patch.parentTaskId, id).projectId !== before.projectId) throw new RuleError(["A subtask has to be in the same project as its parent task."]);
    }
    if (patch.projectId && patch.projectId !== before.projectId && subtasksOf(id, this.data.tasks).length) {
      throw new RuleError(["Move or remove this task's subtasks before moving it to another project."]);
    }
    const keys = changedKeys(before, patch);
    if (!keys.length) return { handedOff: [] };
    const dateKeys = keys.filter((k) => DATE_FIELDS.has(k));
    // Dates that only follow the work this task waits on need no reason; a changed estimate does.
    const ownChange = !sched || keys.includes("durationDays");
    if (dateKeys.length && ownChange && !reason.trim()) throw new ReasonRequiredError(dateKeys);
    const dateReason = ownChange ? reason.trim() : this.followReason(id);
    const next: Task = { ...before, ...patch };
    this.checkDates(next);
    const problems = orderingProblems(next, this.data.tasks, this.data.dependencies).map((x) => x.message);
    if (problems.length) throw new RuleError(problems);
    const changes = Object.fromEntries(keys.map((k) => [k, patch[k]])) as Partial<Task>;
    if ("status" in changes) {
      if (changes.status === "cancelled") throw new RuleError(["Use Cancel task, which asks why it is being cancelled."]);
      changes.completedAt = changes.status === "done" ? this.nowIso() : null;
      // Reopening a cancelled task clears its reason; the history keeps it.
      if (before.status === "cancelled") changes.cancelReason = "";
    }
    await this.update("tasks", id, changes);
    for (const k of keys) {
      const old = k === "status" ? STATUS_LABELS[before.status] : before[k];
      const nu = k === "status" ? STATUS_LABELS[next.status] : patch[k];
      await this.log("task", id, before.projectId, k, old, nu, DATE_FIELDS.has(k) ? dateReason : "");
    }
    if (keys.some((k) => k === "status" || DATE_FIELDS.has(k))) await this.reschedule(successorIds(id, this.data.dependencies));
    return { handedOff: "status" in changes ? await this.handOffAfter(this.task(id)) : [] };
  }

  /**
   * Cancels a task, with a required reason, along with its open subtasks. Cancelled work leaves
   * the active lists for the Completed page, and stops holding up the tasks that waited on it.
   * Returns how many subtasks were cancelled with it.
   */
  async cancelTask(id: ID, reason: string): Promise<number> {
    const t = this.task(id);
    this.requireEdit(this.project(t.projectId));
    const why = reason.trim();
    if (!why) throw new RuleError(["Say why the task is being cancelled."]);
    if (t.status === "cancelled") return 0;
    const subs = subtasksOf(id, this.data.tasks).filter((s) => !isClosed(s.status));
    const now = this.nowIso();
    for (const x of [t, ...subs]) {
      const note = x.id === id ? why : `${why} (cancelled with "${t.title}")`;
      await this.update("tasks", x.id, { status: "cancelled", cancelReason: note, completedAt: now });
      await this.log("task", x.id, x.projectId, "status", STATUS_LABELS[x.status], STATUS_LABELS.cancelled, note);
    }
    await this.reschedule([id, ...subs.map((s) => s.id)].flatMap((x) => successorIds(x, this.data.dependencies)));
    return subs.length;
  }

  /**
   * Re-dates tasks that start when the work they wait on is done, from `ids` downstream.
   * Tasks already under way keep their dates. Returns how many moved.
   */
  private async reschedule(ids: ID[]): Promise<number> {
    const deps = this.data.dependencies;
    const reach = new Set<ID>();
    const stack = [...ids];
    while (stack.length) {
      const id = stack.pop()!;
      if (reach.has(id)) continue;
      reach.add(id);
      stack.push(...successorIds(id, deps));
    }
    let moved = 0;
    for (const t of topoOrder(this.data.tasks.filter((x) => reach.has(x.id)), deps)) {
      const cur = this.task(t.id);
      const s = linkedSchedule(cur, this.data.tasks, deps);
      if (!s || (s.startDate === cur.startDate && s.dueDate === cur.dueDate)) continue;
      await this.update("tasks", cur.id, s);
      const why = this.followReason(cur.id);
      if (cur.startDate !== s.startDate) await this.log("task", cur.id, cur.projectId, "startDate", cur.startDate, s.startDate, why);
      if (cur.dueDate !== s.dueDate) await this.log("task", cur.id, cur.projectId, "dueDate", cur.dueDate, s.dueDate, why);
      moved++;
    }
    return moved;
  }

  /** The history note for dates that follow the tasks a task waits on. */
  private followReason(id: ID): string {
    const titles = predecessorsOf(id, this.data.dependencies).map((p) => `"${this.data.tasks.find((t) => t.id === p)?.title ?? p}"`);
    return `Scheduled to start when ${titles.join(", ")} ${titles.length === 1 ? "is" : "are"} done`;
  }

  /**
   * Moves a task's due date and pushes every downstream task later by the same amount
   * where needed, all under one reason.
   */
  async shiftWithDownstream(id: ID, newDue: string, reason: string): Promise<number> {
    if (!reason.trim()) throw new ReasonRequiredError(["dueDate"]);
    const t = this.task(id);
    this.requireEdit(this.project(t.projectId));
    const moves = cascadeShift(id, newDue, this.data.tasks, this.data.dependencies);
    const why = `${reason.trim()} (moved with "${t.title}")`;
    // Move the furthest-downstream tasks first so every intermediate state stays valid.
    for (const m of [...moves].reverse()) {
      const before = this.task(m.taskId);
      await this.update("tasks", m.taskId, { startDate: m.startDate, dueDate: m.dueDate });
      if (before.startDate !== m.startDate) await this.log("task", m.taskId, before.projectId, "startDate", before.startDate, m.startDate, why);
      if (before.dueDate !== m.dueDate) await this.log("task", m.taskId, before.projectId, "dueDate", before.dueDate, m.dueDate, why);
    }
    await this.update("tasks", id, { dueDate: newDue });
    await this.log("task", id, t.projectId, "dueDate", t.dueDate, newDue, reason.trim());
    return moves.length;
  }

  /** Deletes a task and its subtasks, logging them together. */
  async deleteTask(id: ID): Promise<void> {
    const t = this.task(id);
    const project = this.project(t.projectId);
    this.requireDelete(project);
    const subtasks = subtasksOf(id, this.data.tasks);
    const ids = new Set([id, ...subtasks.map((s) => s.id)]);
    const what = `Task "${t.title}" in "${project.title}"${subtasks.length ? ` with ${subtasks.length} subtask${subtasks.length === 1 ? "" : "s"}` : ""}`;
    await this.logDeletion("task", id, what, project.id, project.departmentId, {
      task: t,
      subtasks,
      dependencies: this.data.dependencies.filter((x) => ids.has(x.predecessorId) || ids.has(x.successorId)),
      memberships: this.data.memberships.filter((x) => x.targetType === "task" && ids.has(x.targetId)),
    });
    const waiting = [...ids].flatMap((x) => successorIds(x, this.data.dependencies)).filter((x) => !ids.has(x));
    for (const s of subtasks) await this.removeTaskRecords(s.id);
    await this.removeTaskRecords(id);
    await this.reschedule(waiting);
  }

  /** The parent for a new or moved subtask. Subtasks go one level deep only. */
  private checkParent(parentId: ID, childId: ID | null): Task {
    const parent = this.data.tasks.find((t) => t.id === parentId);
    if (!parent) throw new RuleError(["That parent task no longer exists."]);
    if (parent.parentTaskId) throw new RuleError([`"${parent.title}" is already a subtask, and subtasks cannot have their own subtasks.`]);
    if (childId && (parentId === childId || subtasksOf(childId, this.data.tasks).length)) {
      throw new RuleError(["A task with subtasks cannot become a subtask itself."]);
    }
    return parent;
  }

  /** Removes a task with its links and invitations. Callers check permission and log first. */
  private async removeTaskRecords(id: ID): Promise<void> {
    for (const s of this.data.stages.filter((x) => x.handoffTaskId === id)) await this.update("stages", s.id, { handoffTaskId: null });
    for (const d of this.data.dependencies.filter((x) => x.predecessorId === id || x.successorId === id)) await this.remove("dependencies", d.id);
    for (const m of this.data.memberships.filter((x) => x.targetType === "task" && x.targetId === id)) await this.remove("memberships", m.id);
    await this.remove("tasks", id);
  }

  // ---- Dependencies ----

  async addDependency(predecessorId: ID, successorId: ID): Promise<void> {
    const pre = this.task(predecessorId);
    const suc = this.task(successorId);
    this.requireEdit(this.project(suc.projectId));
    const problems = dependencyProblems(pre, suc, this.data.dependencies);
    if (problems.length) throw new RuleError(problems);
    const d = await this.create("dependencies", { predecessorId, successorId });
    await this.log("dependency", d.id, suc.projectId, "added", "", `"${pre.title}" before "${suc.title}"`);
    await this.reschedule([successorId]);
  }

  async removeDependency(id: ID): Promise<void> {
    const d = this.data.dependencies.find((x) => x.id === id);
    if (!d) return;
    const suc = this.task(d.successorId);
    const project = this.project(suc.projectId);
    this.requireDelete(project);
    await this.logDeletion("dependency", id, `Link: "${this.task(d.predecessorId).title}" before "${suc.title}"`, project.id, project.departmentId, d);
    await this.remove("dependencies", id);
    await this.reschedule([d.successorId]);
  }

  // ---- People on projects and events ----

  async invite(targetType: Membership["targetType"], targetId: ID, personId: ID): Promise<Membership> {
    this.requireWrite();
    const projectId = targetType === "project" ? targetId : this.task(targetId).projectId;
    const existing = this.data.memberships.find((m) => m.targetType === targetType && m.targetId === targetId && m.personId === personId);
    if (existing) {
      if (existing.status === "declined") await this.update("memberships", existing.id, { status: "invited", invitedAt: this.nowIso(), invitedById: this.me?.id ?? null });
      return existing;
    }
    // Adding yourself is joining, not an invitation.
    const status: MembershipStatus = personId === this.me?.id ? "accepted" : "invited";
    const m = await this.create("memberships", { targetType, targetId, personId, status, invitedById: this.me?.id ?? null, invitedAt: this.nowIso() });
    const who = this.data.people.find((p) => p.id === personId)?.name ?? personId;
    await this.log("membership", m.id, projectId, status === "invited" ? "invited" : "joined", "", who);
    return m;
  }

  async respond(membershipId: ID, status: MembershipStatus): Promise<void> {
    const m = this.data.memberships.find((x) => x.id === membershipId);
    if (!m) return;
    if (m.personId !== this.me?.id && !isAdmin(this.me)) throw new PermissionError("Only the invited person can answer an invitation.");
    await this.update("memberships", membershipId, { status });
  }

  async removeMembership(id: ID): Promise<void> {
    const m = this.data.memberships.find((x) => x.id === id);
    if (!m) return;
    const project = this.project(m.targetType === "project" ? m.targetId : this.task(m.targetId).projectId);
    this.requireDelete(project);
    const who = this.data.people.find((p) => p.id === m.personId)?.name ?? m.personId;
    const what = m.targetType === "project" ? project.title : this.task(m.targetId).title;
    await this.logDeletion("membership", id, `${who} removed from "${what}"`, project.id, project.departmentId, m);
    await this.remove("memberships", id);
  }

  // ---- Project links ----

  async linkProjects(fromProjectId: ID, toProjectId: ID, note = ""): Promise<void> {
    if (fromProjectId === toProjectId) throw new RuleError(["A project cannot link to itself."]);
    this.requireEdit(this.project(fromProjectId));
    const exists = this.data.projectLinks.some(
      (l) => (l.fromProjectId === fromProjectId && l.toProjectId === toProjectId) || (l.fromProjectId === toProjectId && l.toProjectId === fromProjectId),
    );
    if (exists) throw new RuleError(["These projects are already linked."]);
    await this.create("projectLinks", { fromProjectId, toProjectId, note });
  }

  async unlinkProjects(id: ID): Promise<void> {
    const l = this.data.projectLinks.find((x) => x.id === id);
    if (!l) return;
    const from = this.project(l.fromProjectId);
    const to = this.data.projects.find((p) => p.id === l.toProjectId);
    // A lead for either side may remove the link.
    if (!this.canDelete(from) && !(to && this.canDelete(to))) this.requireDelete(from);
    await this.logDeletion("projectLink", id, `Link between "${from.title}" and "${to?.title ?? "a deleted project"}"`, from.id, from.departmentId, l);
    await this.remove("projectLinks", id);
  }

  // ---- Stages and handoffs ----

  async addStage(projectId: ID, s: StageInput): Promise<Stage> {
    this.requireEdit(this.project(projectId));
    if (!s.name.trim()) throw new RuleError(["Name the stage."]);
    this.checkHandoffTask(s.handoffTaskId);
    const existing = stagesFor(projectId, this.data.stages);
    const hasActive = existing.some((x) => x.status === "active");
    const allDone = existing.length > 0 && existing.every((x) => x.status === "complete");
    const order = existing.length ? Math.max(...existing.map((x) => x.order)) + 1 : 1;
    // The first stage starts active. A stage added after every other stage finished does not
    // reopen the project on its own.
    const status: Stage["status"] = !hasActive && !allDone ? "active" : "pending";
    const stage = await this.create("stages", {
      projectId, order, name: s.name.trim(), ownerId: s.ownerId, departmentId: s.departmentId, status, completedAt: null,
      handoffNote: s.handoffNote ?? "", handoffDate: s.handoffDate ?? null, handoffTaskId: s.handoffTaskId ?? null,
    });
    await this.log("stage", stage.id, projectId, "added", "", stage.name);
    return stage;
  }

  async updateStage(id: ID, patch: Partial<StageInput>): Promise<void> {
    const s = this.data.stages.find((x) => x.id === id);
    if (!s) return;
    this.requireEdit(this.project(s.projectId));
    if (patch.name !== undefined && !patch.name.trim()) throw new RuleError(["Name the stage."]);
    this.checkHandoffTask(patch.handoffTaskId);
    if (s.status === "complete" && ("handoffTaskId" in patch || "handoffDate" in patch)) {
      throw new RuleError([`"${s.name}" is already complete.`]);
    }
    await this.update("stages", id, patch.name !== undefined ? { ...patch, name: patch.name.trim() } : patch);
    // A milestone that is already done hands off as soon as it is chosen.
    const t = patch.handoffTaskId ? this.data.tasks.find((x) => x.id === patch.handoffTaskId) : null;
    if (t) await this.handOffAfter(t);
  }

  private checkHandoffTask(taskId: ID | null | undefined) {
    if (taskId && !this.data.tasks.some((t) => t.id === taskId)) throw new RuleError(["That handoff milestone task no longer exists."]);
  }

  async removeStage(id: ID): Promise<void> {
    const s = this.data.stages.find((x) => x.id === id);
    if (!s) return;
    const project = this.project(s.projectId);
    this.requireDelete(project);
    if (s.status !== "pending") throw new RuleError(["Only stages that have not started can be removed."]);
    await this.logDeletion("stage", id, `Stage "${s.name}" of "${project.title}"`, project.id, project.departmentId, s);
    await this.remove("stages", id);
  }

  /** Completes the active stage and hands the project to the next stage's owner. */
  async completeStage(projectId: ID, stageId: ID, note = ""): Promise<{ next: Stage | null }> {
    const project = this.project(projectId);
    this.requireEdit(project);
    return this.handOff(project, stageId, note);
  }

  /**
   * Completes every active stage whose handoff milestone is this task, once it is done. The
   * milestone can be a task in any project, so finishing work in one project can hand off
   * another. Keeps going while a newly active stage's milestone is already done. Runs as part
   * of the task change: whoever may complete the task sets off the handoff. Returns the stages
   * completed.
   */
  private async handOffAfter(task: Task): Promise<Stage[]> {
    const done: Stage[] = [];
    const queue: Task[] = [task];
    while (queue.length && done.length < 50) {
      const current = queue.shift()!;
      for (const stage of stagesTriggeredBy(current, this.data.stages)) {
        const { next } = await this.handOff(this.project(stage.projectId), stage.id, `Handed off automatically: "${current.title}" was completed.`);
        done.push(stage);
        const t = next?.handoffTaskId ? this.data.tasks.find((x) => x.id === next.handoffTaskId) : null;
        if (t) queue.push(t);
      }
    }
    return done;
  }

  private async handOff(project: Project, stageId: ID, note: string): Promise<{ next: Stage | null }> {
    const projectId = project.id;
    const h = completeStage(project, stageId, this.data.stages, this.nowIso());
    for (const u of h.stageUpdates) await this.update("stages", u.id, { status: u.status, completedAt: u.completedAt });
    if (note.trim()) {
      const old = h.completed.handoffNote.trim();
      await this.update("stages", h.completed.id, { handoffNote: old ? `${old}\n${note.trim()}` : note.trim() });
    }
    await this.log("stage", h.completed.id, projectId, "completed", h.completed.name, h.next ? `Handed to ${h.next.name}` : "Project done", note.trim());
    const keys = Object.keys(h.projectUpdate) as (keyof typeof h.projectUpdate)[];
    if (keys.length) {
      await this.update("projects", projectId, h.projectUpdate);
      for (const k of keys) await this.log("project", projectId, projectId, k, project[k], h.projectUpdate[k], `Stage handoff: ${h.completed.name} complete`);
    }
    return { next: h.next };
  }

  // ---- Relationships ----

  /** Links a tracker contact to a project. Returns the existing link if there already is one. */
  async linkRelationship(input: Omit<RelationshipLink, "id" | "syncedAt">): Promise<RelationshipLink> {
    this.requireEdit(this.project(input.projectId));
    const existing = this.data.relationshipLinks.find((r) => r.projectId === input.projectId && r.externalId === input.externalId);
    if (existing) return existing;
    return this.create("relationshipLinks", { ...input, syncedAt: null });
  }

  async unlinkRelationship(id: ID): Promise<void> {
    const r = this.data.relationshipLinks.find((x) => x.id === id);
    if (!r) return;
    const project = this.project(r.projectId);
    this.requireDelete(project);
    await this.logDeletion("relationshipLink", id, `${r.name} unlinked from "${project.title}"`, project.id, project.departmentId, r);
    await this.remove("relationshipLinks", id);
  }

  /** Used by the sync service to refresh names, organizations, and the sync time. */
  async updateRelationshipLink(id: ID, patch: Partial<Omit<RelationshipLink, "id">>): Promise<void> {
    await this.update("relationshipLinks", id, patch);
  }

  // ---- Meetings ----

  /** Meeting notes this person may read (see canSeeMeeting). */
  visibleMeetings(): MeetingNote[] {
    return this.data.meetings.filter((m) => canSeeMeeting(this.me, m, this.data.departments));
  }

  private requireMeeting(id: ID): MeetingNote {
    const m = this.data.meetings.find((x) => x.id === id);
    if (!m || !canSeeMeeting(this.me, m, this.data.departments)) throw new PermissionError("That meeting note is not shared with you.");
    return m;
  }

  async createMeeting(
    input: Omit<MeetingNote, "id" | "createdById" | TeamsField> & Partial<Pick<MeetingNote, TeamsField>>,
  ): Promise<MeetingNote> {
    this.requireWrite();
    return this.create("meetings", { teamsMeetingId: "", teamsJoinUrl: "", transcript: "", ...input, createdById: this.me?.id ?? null });
  }

  /** Saves a transcript fetched from Teams, cut to what a SharePoint long text column holds. */
  async saveTranscript(id: ID, transcript: string): Promise<void> {
    this.requireWrite();
    this.requireMeeting(id);
    const text = transcript.length > 60_000 ? `${transcript.slice(0, 60_000)}\n\n(Cut off here. The full transcript is in Teams.)` : transcript;
    await this.update("meetings", id, { transcript: text });
  }

  async updateMeeting(id: ID, patch: Partial<Omit<MeetingNote, "id">>): Promise<void> {
    this.requireWrite();
    this.requireMeeting(id);
    await this.update("meetings", id, patch);
  }

  /**
   * Deletes a meeting note. Admins only. Tasks assigned in the meeting stay; they just lose the
   * link back to it. A linked Teams meeting, its recording, and its transcript stay in Teams.
   */
  // ---- Idea Parking Lot ----

  /** Adds an idea. Only the title is needed; everything else has a sensible default. */
  async addIdea(input: Pick<Idea, "title"> & Partial<Pick<Idea, "details" | "category" | "departmentId" | "reviewMonth">>): Promise<Idea> {
    this.requireWrite();
    const title = input.title.trim();
    if (!title) throw new RuleError(["Write the idea down first."]);
    return this.create("ideas", {
      title, details: input.details?.trim() ?? "", category: input.category ?? "project",
      departmentId: input.departmentId === undefined ? this.me?.departmentId ?? null : input.departmentId,
      reviewMonth: input.reviewMonth || this.nowIso().slice(0, 7), status: "new", projectId: null,
      submittedById: this.me?.id ?? null, submittedByEmail: this.me?.email ?? this.myEmail, createdAt: this.nowIso(),
    });
  }

  /** Anyone who can make changes can edit an idea: the parking lot is shared. */
  async updateIdea(id: ID, patch: Partial<Omit<Idea, "id" | "submittedById" | "submittedByEmail" | "createdAt">>): Promise<void> {
    this.requireWrite();
    const before = this.data.ideas.find((x) => x.id === id);
    if (!before) throw new RuleError(["That idea no longer exists."]);
    if ("title" in patch && !patch.title?.trim()) throw new RuleError(["An idea needs a few words."]);
    const keys = changedKeys(before, patch);
    if (keys.length) await this.update("ideas", id, Object.fromEntries(keys.map((k) => [k, patch[k]])) as Partial<Idea>);
  }

  canDeleteIdea(idea: Idea): boolean {
    return isAdmin(this.me) || (!!this.me && idea.submittedById === this.me.id);
  }

  /** The person who added it, or an admin. Logged in the deletion log. */
  async deleteIdea(id: ID): Promise<void> {
    const idea = this.data.ideas.find((x) => x.id === id);
    if (!idea) return;
    if (!this.canDeleteIdea(idea)) throw new PermissionError("Only the person who added an idea, or an admin, can delete it.");
    await this.logDeletion("idea", id, `Idea "${idea.title}"`, null, idea.departmentId, idea);
    await this.remove("ideas", id);
  }

  async deleteMeeting(id: ID): Promise<void> {
    this.requireAdmin();
    const m = this.data.meetings.find((x) => x.id === id);
    if (!m) return;
    const tasks = this.data.tasks.filter((t) => t.sourceMeetingId === id);
    await this.logDeletion("meeting", id, `Meeting note "${m.title}" (${m.date})`, null, m.departmentId, { meeting: m, taskIds: tasks.map((t) => t.id) });
    for (const t of tasks) await this.update("tasks", t.id, { sourceMeetingId: null });
    await this.remove("meetings", id);
  }

  // ---- Admin: departments, output types, people ----

  async saveDepartment(input: Omit<Department, "id">, id?: ID): Promise<void> {
    this.requireAdmin();
    if (!input.name.trim()) throw new RuleError(["Name the department."]);
    if (id && input.parentId) {
      // Prevent making a department its own ancestor.
      let cur: ID | null = input.parentId;
      while (cur) {
        if (cur === id) throw new RuleError(["A department cannot sit under itself."]);
        cur = this.data.departments.find((d) => d.id === cur)?.parentId ?? null;
      }
    }
    if (id) {
      const before = this.data.departments.find((d) => d.id === id)!;
      await this.update("departments", id, input);
      for (const k of changedKeys(before as Omit<Department, "id">, input)) await this.log("department", id, null, k, before[k], input[k]);
    } else {
      const d = await this.create("departments", { ...input, name: input.name.trim() });
      await this.log("department", d.id, null, "created", "", d.name);
    }
  }

  async deleteDepartment(id: ID): Promise<void> {
    this.requireAdmin();
    const problems: string[] = [];
    if (this.data.projects.some((p) => p.departmentId === id)) problems.push("Move its projects to another department first.");
    if (this.data.departments.some((d) => d.parentId === id)) problems.push("Remove or move its sub-departments first.");
    if (problems.length) throw new RuleError(problems);
    const d = this.data.departments.find((x) => x.id === id);
    if (!d) return;
    await this.logDeletion("department", id, `Department "${d.name}"`, null, id, d);
    await this.remove("departments", id);
  }

  // ---- Lines of effort ----

  canManageLineOfEffort(departmentId: ID): boolean {
    return canManageLinesOfEffort(this.me, departmentId, this.data.departments);
  }

  canDeleteLineOfEffort(l: LineOfEffort): boolean {
    return canDeleteInDepartment(this.me, l.departmentId, this.data.departments);
  }

  async saveLineOfEffort(input: Omit<LineOfEffort, "id">, id?: ID): Promise<LineOfEffort> {
    const before = id ? this.data.linesOfEffort.find((l) => l.id === id) : undefined;
    if (id && !before) throw new RuleError(["That line of effort no longer exists."]);
    // Moving one to another department needs rights in both.
    for (const d of new Set([input.departmentId, before?.departmentId].filter(Boolean) as ID[])) {
      if (!this.canManageLineOfEffort(d)) {
        throw new PermissionError("Only admins, the department's owner, or its Department Task Lead can change its lines of effort.");
      }
    }
    const problems: string[] = [];
    const name = input.name.trim();
    if (!name) problems.push("Name the line of effort.");
    if (!this.data.departments.some((d) => d.id === input.departmentId)) problems.push("Choose a department.");
    if (this.data.linesOfEffort.some((l) => l.id !== id && l.name.trim().toLowerCase() === name.toLowerCase())) problems.push("Another line of effort already has that name.");
    if (problems.length) throw new RuleError(problems);
    const clean = { ...input, name, description: input.description.trim() };
    if (before) {
      const keys = changedKeys(before, clean) as (keyof typeof clean)[];
      if (keys.length) {
        await this.update("linesOfEffort", before.id, Object.fromEntries(keys.map((k) => [k, clean[k]])));
        for (const k of keys) await this.log("lineOfEffort", before.id, null, k, before[k], clean[k]);
      }
      return { ...before, ...clean };
    }
    const l = await this.create("linesOfEffort", clean);
    await this.log("lineOfEffort", l.id, null, "created", "", l.name);
    return l;
  }

  /** Deletes a line of effort that no project uses. Otherwise mark it inactive. */
  async deleteLineOfEffort(id: ID): Promise<void> {
    const l = this.data.linesOfEffort.find((x) => x.id === id);
    if (!l) return;
    if (!this.canDeleteLineOfEffort(l)) {
      throw new PermissionError("Only admins and the department's Department Task Lead can delete.");
    }
    const n = this.data.projects.filter((p) => p.lineOfEffortId === id).length;
    if (n) throw new RuleError([`${n} project${n === 1 ? " is" : "s are"} under this line of effort. Move ${n === 1 ? "it" : "them"} first, or mark the line of effort inactive.`]);
    await this.logDeletion("lineOfEffort", id, `Line of effort "${l.name}"`, null, l.departmentId, l);
    await this.remove("linesOfEffort", id);
  }

  async saveOutputType(input: Omit<OutputType, "id">, id?: ID): Promise<void> {
    this.requireAdmin();
    if (!input.name.trim()) throw new RuleError(["Name the output type."]);
    if (id) await this.update("outputTypes", id, input);
    else await this.create("outputTypes", { ...input, name: input.name.trim() });
  }

  async deleteOutputType(id: ID): Promise<void> {
    this.requireAdmin();
    if (this.data.projects.some((p) => p.outputTypeIds.includes(id))) {
      throw new RuleError(["Projects still use this output type. Turn it off instead, so old projects keep their label."]);
    }
    const o = this.data.outputTypes.find((x) => x.id === id);
    if (!o) return;
    await this.logDeletion("outputType", id, `Output type "${o.name}"`, null, null, o);
    await this.remove("outputTypes", id);
  }

  async savePerson(input: Omit<Person, "id">, id?: ID): Promise<Person> {
    this.requireAdmin();
    const email = input.email.trim().toLowerCase();
    const problems: string[] = [];
    if (!input.name.trim()) problems.push("Enter a name.");
    if (!/^\S+@\S+\.\S+$/.test(email)) problems.push("Enter a valid email address.");
    if (this.data.people.some((p) => p.email.toLowerCase() === email && p.id !== id)) problems.push("Someone already uses that email.");
    if (id === this.me?.id && input.role !== "admin") problems.push("You cannot remove your own admin role.");
    if (input.role === "deptLead" && !input.leadDepartmentIds.length) problems.push("Choose the departments this Department Task Lead keeps data for.");
    if (input.managerId && id && wouldLoopReporting(id, input.managerId, this.data.people)) {
      problems.push("That would make a reporting loop (someone would report to themselves through others).");
    }
    if (problems.length) throw new RuleError(problems);
    const clean = {
      ...input, name: input.name.trim(), email,
      leadDepartmentIds: input.role === "deptLead" ? input.leadDepartmentIds : [],
    };
    if (id) {
      const before = this.data.people.find((p) => p.id === id)!;
      await this.update("people", id, clean);
      for (const k of changedKeys(before as Omit<Person, "id">, clean)) await this.log("person", id, null, k, before[k], clean[k]);
      return { ...before, ...clean };
    }
    const p = await this.create("people", clean);
    await this.log("person", p.id, null, "added", "", p.name);
    return p;
  }

  /** Columns this version of the app needs that the SharePoint lists do not have yet. Admins only. */
  async missingColumns(): Promise<string[]> {
    this.requireAdmin();
    return this.backend.missingColumns();
  }

  /** Adds any missing lists and columns, keeping all data. Admins only. */
  async updateLists(): Promise<void> {
    this.requireAdmin();
    await this.backend.setup();
    await this.refresh();
  }

  /**
   * First-run setup: creates the lists, adds the person running it as the first admin, and
   * fills in the standard departments and output types if the lists are empty.
   */
  async bootstrap(name: string, email: string, seed: { departments: string[]; outputTypes: string[] }): Promise<void> {
    await this.backend.setup();
    await this.refresh();
    let me = this.data.people.find((p) => p.email.toLowerCase() === email.toLowerCase());
    if (!me) me = await this.create("people", { name, email: email.toLowerCase(), role: "admin", departmentId: null, weeklyCapacityHours: 32, active: true, managerId: null, leadDepartmentIds: [] });
    else if (me.role !== "admin") await this.update("people", me.id, { role: "admin" });
    this.me = { ...me, role: "admin" };
    if (!this.data.departments.length) for (const d of seed.departments) await this.create("departments", { name: d, parentId: null, ownerId: null });
    if (!this.data.outputTypes.length) {
      for (const [i, o] of seed.outputTypes.entries()) await this.create("outputTypes", { name: o, active: true, sortOrder: i + 1 });
    }
  }
}
