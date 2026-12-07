import { describe, expect, it } from "vitest";
import { buildSeed } from "@/data/seed";
import { cancelledTasks, completedProjects, completedTasks, projectCompletedOn } from "@/domain/completed";

const TODAY = "2026-10-19";
const data = buildSeed(TODAY);
const all = { q: "", departments: null, since: "" };

describe("Completed page", () => {
  it("keeps cancelled tasks apart from completed ones, newest first", () => {
    const done = completedTasks(data, all);
    expect(done.every((t) => t.status === "done")).toBe(true);
    expect(done.map((t) => t.completedAt)).toEqual([...done.map((t) => t.completedAt)].sort().reverse());
    expect(cancelledTasks(data, all).map((t) => t.title)).toEqual(["Briefing 2 dinner reception"]);
  });

  it("searches cancel reasons and filters by finish date", () => {
    expect(cancelledTasks(data, { ...all, q: "room only" })).toHaveLength(1);
    expect(completedTasks(data, { ...all, since: "2026-10-01" }).every((t) => t.completedAt!.slice(0, 10) >= "2026-10-01")).toBe(true);
  });

  it("dates a completed project from its history, else its due date", () => {
    const p = data.projects.find((x) => x.status === "done")!;
    expect(projectCompletedOn(p, data)).toBe(p.dueDate);
    const withHistory = { audit: [{ entityType: "project", entityId: p.id, field: "status", newValue: "done", changedAt: "2026-09-02T10:00:00Z" }] } as never;
    expect(projectCompletedOn(p, withHistory)).toBe("2026-09-02");
    expect(completedProjects(data, all).map((x) => x.project.id)).toContain(p.id);
  });
});
