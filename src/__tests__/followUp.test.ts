import { describe, expect, it } from "vitest";
import { clearFollowUp, followUpNotes, pendingFollowUp, readFollowUp } from "@/integrations/relationships/followUp";

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};

describe("follow-ups from the Relationship Tracker", () => {
  it("reads the follow-up from the address", () => {
    const q = new URLSearchParams({
      newTask: "followup", title: "Send the ChinaCon agenda", due: "2026-12-30", owner: "IHarris@frontsec.org",
      contact: "Jane Doe", org: "Example Institute", link: "https://isaacah-source.github.io/FrontSec/#/contacts/12", note: "Asked for the agenda.",
    });
    const r = readFollowUp(`?${q}`)!;
    expect(r).toMatchObject({ title: "Send the ChinaCon agenda", dueDate: "2026-12-30", ownerEmail: "iharris@frontsec.org", contactName: "Jane Doe" });
    expect(followUpNotes(r)).toBe(
      "Relationship follow-up: Jane Doe, Example Institute\nAsked for the agenda.\nContact in the Relationship Tracker: https://isaacah-source.github.io/FrontSec/#/contacts/12",
    );
  });

  it("ignores other addresses, bad dates and links that are not https", () => {
    expect(readFollowUp("?tab=projects")).toBeNull();
    const r = readFollowUp("?newTask=followup&contact=Jane+Doe&due=next+week&link=javascript:alert(1)")!;
    expect(r).toMatchObject({ title: "Follow up with Jane Doe", dueDate: null, contactUrl: "" });
  });

  it("keeps the follow-up until the dialog closes", () => {
    const store = memory();
    store.setItem("fsi.followUpTask", JSON.stringify(readFollowUp("?newTask=followup&contact=Jane")));
    expect(pendingFollowUp(store)?.contactName).toBe("Jane");
    clearFollowUp(store);
    expect(pendingFollowUp(store)).toBeNull();
  });
});
