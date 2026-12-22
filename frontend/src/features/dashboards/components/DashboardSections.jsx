import { useEffect, useRef, useState } from "react";

export function SectionHeading({ eyebrow, title, description, action, id }) {
  return (
    <div
      id={id}
      className="section-heading flex min-w-0 flex-wrap items-end justify-between gap-3"
    >
      <div className="min-w-0 flex-[1_1_24rem]">
        {eyebrow && (
          <p className="text-primary mb-1 text-xs font-semibold tracking-wider uppercase">
            {eyebrow}
          </p>
        )}
        <h2 className="text-foreground text-xl font-semibold tracking-tight">
          {title}
        </h2>
        {description && (
          <p className="text-muted-foreground mt-1 max-w-3xl text-sm leading-6">
            {description}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}

export function DashboardSection({ children, className = "", id }) {
  return (
    <section id={id} className={`min-w-0 scroll-mt-16 space-y-4 ${className}`}>
      {children}
    </section>
  );
}

/** Keep the current section visible without scrolling the page horizontally. */
export function DashboardNavigation({ sections, label }) {
  const [activeId, setActiveId] = useState(sections[0].id);
  const navigation = useRef(null);
  const strip = useRef(null);

  useEffect(() => {
    const targets = sections
      .map(({ id }) => document.getElementById(id))
      .filter(Boolean);
    let frame;
    function update() {
      frame = undefined;
      const cutoff = navigation.current.getBoundingClientRect().bottom + 40;
      const visible = targets.findLast(
        (target) => target.getBoundingClientRect().top <= cutoff
      );
      setActiveId(visible?.id ?? sections[0].id);
    }
    function scheduleUpdate() {
      frame ??= requestAnimationFrame(update);
    }
    scheduleUpdate();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, [sections]);

  useEffect(() => {
    const container = strip.current;
    const current = container.querySelector('[aria-current="location"]');
    if (!current) return;
    const left = current.offsetLeft;
    const right = left + current.offsetWidth;
    if (
      left < container.scrollLeft ||
      right > container.scrollLeft + container.clientWidth
    ) {
      container.scrollLeft =
        left - (container.clientWidth - current.offsetWidth) / 2;
    }
  }, [activeId]);

  return (
    <nav
      ref={navigation}
      aria-label={label}
      className="border-border bg-card sticky top-[var(--workspace-header-height,4.5rem)] z-20 min-w-0 rounded-xl border p-1 shadow-sm [@media(max-height:32rem)]:static"
    >
      <div
        ref={strip}
        className="relative flex min-w-0 items-center gap-1 overflow-x-auto"
      >
        {sections.map(({ id, label }) => (
          <a
            key={id}
            href={`#${id}`}
            aria-current={id === activeId ? "location" : undefined}
            className={`focus-visible:ring-ring flex min-h-10 shrink-0 items-center rounded-lg px-3 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset ${
              id === activeId
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-accent hover:text-foreground"
            }`}
          >
            {label}
          </a>
        ))}
      </div>
    </nav>
  );
}
