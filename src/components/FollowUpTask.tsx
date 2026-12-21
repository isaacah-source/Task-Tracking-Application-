import { useState } from "react";
import { useStore } from "@/data/store";
import { clearFollowUp, followUpNotes, pendingFollowUp } from "@/integrations/relationships/followUp";
import { TaskDialog } from "./TaskDialog";

/**
 * Opens the new-task dialog for a follow-up sent from the Relationship Tracker. The project
 * always starts blank so the person chooses where the task goes; the owner is the person the
 * tracker named when they are in the People list, else the person signed in.
 */
export function FollowUpTask() {
  const { data, me } = useStore();
  const [request, setRequest] = useState(() => pendingFollowUp());
  if (!request || !me) return null;
  const owner = data.people.find((p) => p.active && p.email.toLowerCase() === request.ownerEmail) ?? me;
  const close = () => {
    clearFollowUp();
    setRequest(null);
  };
  return (
    <TaskDialog
      open
      chooseProject
      canEdit
      projectId=""
      ownerId={owner.id}
      start={{ title: request.title, dueDate: request.dueDate, notes: followUpNotes(request) }}
      intro={`From the Relationship Tracker${request.contactName ? `: ${request.contactName}` : ""}. Choose the project this task belongs to.`}
      onClose={close}
    />
  );
}
