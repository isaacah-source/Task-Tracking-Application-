/**
 * A follow-up sent over from the Relationship Tracker. Its "Create task" button opens this app
 * with the follow-up in the address, for example
 *   /?newTask=followup&title=Follow+up+with+Jane+Doe&due=2026-12-30&owner=ike@frontsec.org
 *     &contact=Jane+Doe&org=Example+Institute&link=https://...#/contacts/12&note=...
 * The request is kept for this browser tab until the task dialog closes, so it survives the
 * Microsoft sign-in redirect. Nothing is saved until the person picks a project and presses Save.
 */
export interface FollowUpRequest {
  title: string;
  dueDate: string | null;
  ownerEmail: string;
  contactName: string;
  organization: string;
  /** The contact's page in the Relationship Tracker (https only). */
  contactUrl: string;
  note: string;
}

const KEY = "fsi.followUpTask";
const clip = (s: string | null, max: number) => (s ?? "").trim().slice(0, max);

/** The follow-up in a query string, or null when there is none. */
export function readFollowUp(search: string): FollowUpRequest | null {
  const p = new URLSearchParams(search);
  if (p.get("newTask") !== "followup") return null;
  const contactName = clip(p.get("contact"), 200);
  const due = clip(p.get("due"), 10);
  const link = clip(p.get("link"), 1000);
  return {
    title: clip(p.get("title"), 250) || (contactName ? `Follow up with ${contactName}` : "Relationship follow-up"),
    dueDate: /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : null,
    ownerEmail: clip(p.get("owner"), 200).toLowerCase(),
    contactName,
    organization: clip(p.get("org"), 200),
    contactUrl: /^https:\/\//i.test(link) ? link : "",
    note: clip(p.get("note"), 2000),
  };
}

/** The task notes: who it is about and a link back to their page in the Relationship Tracker. */
export function followUpNotes(r: FollowUpRequest): string {
  const who = [r.contactName, r.organization].filter(Boolean).join(", ");
  return [
    who && `Relationship follow-up: ${who}`,
    r.note,
    r.contactUrl && `Contact in the Relationship Tracker: ${r.contactUrl}`,
  ].filter(Boolean).join("\n");
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function session(): Store | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/**
 * Called once at start-up, before sign-in: keeps a follow-up from the address for this tab and
 * takes it out of the address bar so a reload does not open the dialog again.
 */
export function captureFollowUp(loc: Pick<Location, "search" | "pathname" | "hash"> = window.location, store: Store | null = session()): void {
  const r = readFollowUp(loc.search);
  if (!r) return;
  try {
    store?.setItem(KEY, JSON.stringify(r));
  } catch {
    /* storage blocked: the dialog still opens on this load */
  }
  const rest = new URLSearchParams(loc.search);
  for (const k of ["newTask", "title", "due", "owner", "contact", "org", "link", "note"]) rest.delete(k);
  const q = rest.toString();
  try {
    window.history.replaceState(window.history.state, "", `${loc.pathname}${q ? `?${q}` : ""}${loc.hash}`);
  } catch {
    /* not in a browser */
  }
  pendingInMemory = r;
}

let pendingInMemory: FollowUpRequest | null = null;

export function pendingFollowUp(store: Store | null = session()): FollowUpRequest | null {
  try {
    const raw = store?.getItem(KEY);
    if (raw) return JSON.parse(raw) as FollowUpRequest;
  } catch {
    /* fall back to this page load's copy */
  }
  return pendingInMemory;
}

export function clearFollowUp(store: Store | null = session()): void {
  pendingInMemory = null;
  try {
    store?.removeItem(KEY);
  } catch {
    /* nothing to clear */
  }
}
