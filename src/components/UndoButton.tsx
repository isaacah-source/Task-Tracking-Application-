import { Undo2 } from "lucide-react";
import { useStore } from "@/data/store";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";

/**
 * "Undo last action": reverses the last change made in this browser tab, saying which one.
 * Deletions can't be undone this way; the button says so instead.
 */
export function UndoButton({ className }: { className?: string }) {
  const { repo, run, toast } = useStore();
  const last = repo.lastAction();

  async function undo() {
    const out = await run(() => repo.undoLast());
    if (out) toast(`Undone: ${out.label}.${out.skipped ? ` ${out.skipped} change${out.skipped === 1 ? " was" : "s were"} left as is because someone changed ${out.skipped === 1 ? "it" : "them"} since.` : ""}`);
  }

  return (
    <div className={cn("grid gap-1", className)}>
      <Button
        type="button" variant="outline" size="sm" className="w-full justify-start"
        disabled={!last || !!last.blocked} onClick={undo}
        title={last ? last.blocked ?? `Undo: ${last.label}` : "Nothing to undo"}
      >
        <Undo2 />Undo last action
      </Button>
      <p className="truncate text-[11px] text-muted-foreground" title={last?.label}>
        {!last ? "Nothing to undo." : last.blocked ? `Last: ${last.label} (deletions can't be undone)` : last.label}
      </p>
    </div>
  );
}
