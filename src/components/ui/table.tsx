import * as React from "react";
import { cn } from "@/lib/utils";

/** Height of the phone tab bar at the bottom of the screen, when it is showing. */
function bottomInset(): number {
  const nav = document.querySelector<HTMLElement>("[data-bottom-nav]");
  return nav && nav.offsetParent !== null ? nav.getBoundingClientRect().height : 0;
}

/**
 * A table that scrolls sideways when it is wider than the screen. While the table's own
 * scrollbar is below the bottom of the screen, a copy of it stays pinned to the bottom edge,
 * so the sideways scroll is always in reach. The two move together.
 */
export function Table({ className, ...props }: React.TableHTMLAttributes<HTMLTableElement>) {
  const box = React.useRef<HTMLDivElement>(null);
  const bar = React.useRef<HTMLDivElement>(null);
  const [pin, setPin] = React.useState<{ left: number; width: number; bottom: number; scrollWidth: number } | null>(null);

  React.useEffect(() => {
    const el = box.current;
    if (!el) return;
    const update = () => {
      const r = el.getBoundingClientRect();
      const inset = bottomInset();
      const screenBottom = window.innerHeight - inset;
      const overflows = el.scrollWidth > el.clientWidth + 1;
      // Pin while the table is on screen but its bottom edge (and scrollbar) is not.
      const show = overflows && r.top < screenBottom - 48 && r.bottom > screenBottom;
      setPin((cur) => {
        if (!show) return null;
        const next = { left: r.left, width: r.width, bottom: inset, scrollWidth: el.scrollWidth };
        return cur && cur.left === next.left && cur.width === next.width && cur.bottom === next.bottom && cur.scrollWidth === next.scrollWidth ? cur : next;
      });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    window.addEventListener("scroll", update, { capture: true, passive: true });
    window.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("scroll", update, { capture: true });
      window.removeEventListener("resize", update);
    };
  }, []);

  // Start the pinned bar where the table already is.
  React.useEffect(() => {
    if (pin && bar.current && box.current) bar.current.scrollLeft = box.current.scrollLeft;
  }, [pin]);

  return (
    <>
      <div
        ref={box}
        className="relative w-full overflow-x-auto rounded-lg border bg-card"
        onScroll={() => {
          if (bar.current && box.current && bar.current.scrollLeft !== box.current.scrollLeft) bar.current.scrollLeft = box.current.scrollLeft;
        }}
      >
        <table className={cn("w-full caption-bottom text-sm", className)} {...props} />
      </div>
      {pin && (
        <div
          ref={bar}
          aria-hidden
          data-pinned-scrollbar
          className="fixed z-30 min-h-[14px] overflow-x-auto overflow-y-hidden border-t bg-card/95 shadow-[0_-2px_6px_rgba(0,0,0,0.06)] print:hidden"
          style={{ left: pin.left, width: pin.width, bottom: pin.bottom }}
          onScroll={() => {
            if (bar.current && box.current && box.current.scrollLeft !== bar.current.scrollLeft) box.current.scrollLeft = bar.current.scrollLeft;
          }}
        >
          <div style={{ width: pin.scrollWidth, height: 1 }} />
        </div>
      )}
    </>
  );
}
export function THead(props: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className="bg-muted/60 [&_tr]:border-b" {...props} />;
}
export function TBody(props: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className="[&_tr:last-child]:border-0" {...props} />;
}
export function TR({ className, ...props }: React.HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={cn("border-b transition-colors hover:bg-muted/40", className)} {...props} />;
}
export function TH({ className, ...props }: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return <th className={cn("h-9 px-3 text-left align-middle text-xs font-semibold uppercase tracking-wide text-muted-foreground", className)} {...props} />;
}
export function TD({ className, ...props }: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn("px-3 py-2 align-middle", className)} {...props} />;
}
