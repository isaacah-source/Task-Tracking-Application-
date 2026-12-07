import { useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronDown, ChevronRight, FolderPlus, Lightbulb, Plus, Trash2 } from "lucide-react";
import { useStore } from "@/data/store";
import type { Idea, IdeaCategory, IdeaStatus } from "@/domain/types";
import { IDEA_CATEGORY_LABELS, IDEA_STATUS_LABELS } from "@/domain/types";
import { canWrite } from "@/domain/permissions";
import { addMonths, formatDate, monthLabel } from "@/domain/dates";
import { DepartmentSelect, Empty, PageHeader, deptName, personName } from "@/components/common";
import { ProjectForm, blankProject } from "@/components/ProjectForm";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";

const OPEN: IdeaStatus[] = ["new", "discuss"];
const STATUS_VARIANT: Record<IdeaStatus, "info" | "warning" | "success" | "muted"> = { new: "info", discuss: "warning", adopted: "success", notNow: "muted" };

/**
 * The Idea Parking Lot: a quick place to write down possible projects or work, so the monthly
 * review can go through them together. Adding one takes a single line; details are optional.
 */
export default function IdeasPage() {
  const { data, me, repo, run, today } = useStore();
  const thisMonth = today.slice(0, 7);
  const writable = canWrite(me);
  const [promote, setPromote] = useState<Idea | null>(null);
  const [showDecided, setShowDecided] = useState(false);
  const nav = useNavigate();

  const { byMonth, decided } = useMemo(() => {
    const open = data.ideas.filter((i) => OPEN.includes(i.status));
    // Anything from an earlier month that was not reviewed yet comes up this month.
    const groups = new Map<string, Idea[]>();
    for (const i of open) {
      const m = i.reviewMonth < thisMonth ? thisMonth : i.reviewMonth;
      groups.set(m, [...(groups.get(m) ?? []), i]);
    }
    for (const list of groups.values()) list.sort((a, b) => Number(b.status === "discuss") - Number(a.status === "discuss") || b.createdAt.localeCompare(a.createdAt));
    return {
      byMonth: [...groups].sort(([a], [b]) => a.localeCompare(b)),
      decided: data.ideas.filter((i) => !OPEN.includes(i.status)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    };
  }, [data, thisMonth]); // data, not data.ideas: adding an idea updates the list in place

  return (
    <>
      <PageHeader
        title="Idea Parking Lot"
        description="Jot down ideas for projects or work as they come up. Each month's review goes through them together."
      />
      {writable ? <QuickAdd thisMonth={thisMonth} /> : <Empty>Your account is view-only, so you can read ideas but not add them.</Empty>}

      {byMonth.length === 0 ? <Empty>No ideas waiting. Add the first one above.</Empty> : (
        <div className="grid gap-6">
          {byMonth.map(([month, ideas]) => (
            <section key={month}>
              <h2 className="mb-2 text-base font-semibold">
                {month === thisMonth ? `This month's review: ${monthLabel(`${month}-01`)}` : `${monthLabel(`${month}-01`)} review`}
                <span className="ml-2 text-sm font-normal text-muted-foreground">{ideas.length} idea{ideas.length === 1 ? "" : "s"}</span>
              </h2>
              <div className="grid gap-2">{ideas.map((i) => <IdeaCard key={i.id} idea={i} thisMonth={thisMonth} onPromote={() => setPromote(i)} />)}</div>
            </section>
          ))}
        </div>
      )}

      {decided.length > 0 && (
        <section className="mt-8">
          <button className="mb-2 flex items-center gap-1 text-base font-semibold" onClick={() => setShowDecided((x) => !x)}>
            {showDecided ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}Decided ({decided.length})
          </button>
          {showDecided && <div className="grid gap-2">{decided.map((i) => <IdeaCard key={i.id} idea={i} thisMonth={thisMonth} onPromote={() => setPromote(i)} />)}</div>}
        </section>
      )}

      <Dialog open={!!promote} onOpenChange={(o) => !o && setPromote(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>Start a project from this idea</DialogTitle></DialogHeader>
          {promote && (
            <ProjectForm
              initial={{ ...blankProject(me?.id ?? null, promote.departmentId ?? me?.departmentId ?? null), title: promote.title, operationalDetails: promote.details }}
              submitLabel="Create project"
              onCancel={() => setPromote(null)}
              onSubmit={async (v) => {
                const p = await run(async () => {
                  const created = await repo.createProject(v);
                  await repo.updateIdea(promote.id, { status: "adopted", projectId: created.id });
                  return created;
                }, "Project created from the idea");
                if (p) {
                  setPromote(null);
                  nav(`/projects/${p.id}`);
                }
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

/** One line and Enter. "More" opens the optional fields, which stay open for the next idea. */
function QuickAdd({ thisMonth }: { thisMonth: string }) {
  const { data, me, repo, run } = useStore();
  const [title, setTitle] = useState("");
  const [more, setMore] = useState(false);
  const [details, setDetails] = useState("");
  const [category, setCategory] = useState<IdeaCategory>("project");
  const [dept, setDept] = useState<string | null>(me?.departmentId ?? null);
  const [month, setMonth] = useState(thisMonth);
  const input = useRef<HTMLInputElement>(null);

  async function add() {
    if (!title.trim()) return;
    const ok = await run(() => repo.addIdea({ title, details, category, departmentId: dept, reviewMonth: month }).then(() => true), "Idea added");
    if (ok) {
      setTitle("");
      setDetails("");
      input.current?.focus();
    }
  }

  return (
    <Card className="mb-6">
      <CardContent className="grid gap-3 pt-4">
        <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(e) => (e.preventDefault(), add())}>
          <div className="relative flex-1">
            <Lightbulb className="absolute left-2.5 top-2.5 h-4 w-4 text-amber-500" />
            <Input ref={input} className="pl-8" placeholder="What's the idea? Press Enter to add it." value={title} onChange={(e) => setTitle(e.target.value)} aria-label="New idea" />
          </div>
          <div className="flex gap-2">
            <Button type="submit" disabled={!title.trim()}><Plus />Add idea</Button>
            <Button type="button" variant="ghost" onClick={() => setMore((x) => !x)}>{more ? "Fewer fields" : "More"}</Button>
          </div>
        </form>
        {more && (
          <div className="grid gap-2 sm:grid-cols-3">
            <Textarea className="sm:col-span-3" rows={2} placeholder="Details, links, who to talk to (optional)" value={details} onChange={(e) => setDetails(e.target.value)} />
            <Select value={category} onChange={(e) => setCategory(e.target.value as IdeaCategory)} aria-label="Kind of idea">
              {Object.entries(IDEA_CATEGORY_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </Select>
            <DepartmentSelect departments={data.departments} value={dept} onChange={setDept} allowEmpty emptyLabel="Whole organization" />
            <Select value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Review month">
              {[0, 1, 2, 3].map((n) => {
                const m = addMonths(`${thisMonth}-01`, n).slice(0, 7);
                return <option key={m} value={m}>Review in {monthLabel(`${m}-01`)}</option>;
              })}
            </Select>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function IdeaCard({ idea, thisMonth, onPromote }: { idea: Idea; thisMonth: string; onPromote: () => void }) {
  const { data, me, repo, run } = useStore();
  const writable = canWrite(me);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(idea.title);
  const [details, setDetails] = useState(idea.details);
  const project = idea.projectId ? data.projects.find((p) => p.id === idea.projectId) : null;
  const set = (patch: Partial<Idea>) => run(() => repo.updateIdea(idea.id, patch));
  const months = [0, 1, 2, 3].map((n) => addMonths(`${thisMonth}-01`, n).slice(0, 7));

  return (
    <Card>
      <CardContent className="grid gap-2 p-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          {editing ? (
            <form
              className="grid w-full gap-2"
              onSubmit={async (e) => {
                e.preventDefault();
                await set({ title, details });
                setEditing(false);
              }}
            >
              <Input value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Idea" autoFocus />
              <Textarea rows={2} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Details (optional)" />
              <div className="flex gap-2">
                <Button size="sm" type="submit" disabled={!title.trim()}>Save</Button>
                <Button size="sm" type="button" variant="ghost" onClick={() => setEditing(false)}>Never mind</Button>
              </div>
            </form>
          ) : (
            <button type="button" className="min-w-0 flex-1 text-left" disabled={!writable} onClick={() => setEditing(true)} title={writable ? "Click to edit" : undefined}>
              <div className="font-medium">{idea.title}</div>
              {idea.details && <div className="whitespace-pre-wrap text-sm text-muted-foreground">{idea.details}</div>}
            </button>
          )}
          {!editing && <Badge variant={STATUS_VARIANT[idea.status]}>{IDEA_STATUS_LABELS[idea.status]}</Badge>}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>{IDEA_CATEGORY_LABELS[idea.category]}</span>
          {idea.departmentId && <span>{deptName(data, idea.departmentId)}</span>}
          <span>{personName(data, idea.submittedById) || idea.submittedByEmail}, {formatDate(idea.createdAt.slice(0, 10))}</span>
          {project && <Link to={`/projects/${project.id}`} className="font-medium text-foreground hover:underline">Project: {project.title}</Link>}
        </div>
        {writable && !editing && (
          <div className="flex flex-wrap items-center gap-2">
            <Select className="h-8 w-auto text-sm md:text-xs" value={idea.status} onChange={(e) => set({ status: e.target.value as IdeaStatus })} aria-label="Status">
              {Object.entries(IDEA_STATUS_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </Select>
            {OPEN.includes(idea.status) && (
              <Select className="h-8 w-auto text-sm md:text-xs" value={months.includes(idea.reviewMonth) ? idea.reviewMonth : thisMonth} onChange={(e) => set({ reviewMonth: e.target.value })} aria-label="Review month">
                {months.map((m) => <option key={m} value={m}>Review in {monthLabel(`${m}-01`)}</option>)}
              </Select>
            )}
            {!project && <Button size="sm" variant="outline" onClick={onPromote}><FolderPlus />Start a project</Button>}
            {repo.canDeleteIdea(idea) && (
              <Button
                size="sm" variant="ghost" className="ml-auto text-red-700 hover:bg-red-50"
                onClick={() => confirm(`Delete the idea "${idea.title}"?`) && run(() => repo.deleteIdea(idea.id), "Idea deleted")}
              >
                <Trash2 />Delete
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
