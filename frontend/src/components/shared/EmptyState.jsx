import { Inbox } from "@/components/ui/icons.jsx";

export function EmptyState({ title, description, action, icon: Icon = Inbox }) {
  return (
    <div className="empty-state border-border bg-card grid min-h-48 min-w-0 place-items-center rounded-2xl border border-dashed px-4 py-8 text-center">
      <div className="w-full max-w-[32rem] min-w-0">
        <span className="border-primary/10 bg-primary/10 text-primary mx-auto grid size-12 place-items-center rounded-2xl border">
          <Icon size={21} strokeWidth={1.8} aria-hidden="true" />
        </span>
        <h2 className="text-foreground mt-4 text-base font-semibold tracking-tight text-balance">
          {title}
        </h2>
        <p className="text-muted-foreground mt-2 text-sm leading-6 text-pretty">
          {description}
        </p>
        {action ? <div className="mt-5">{action}</div> : null}
      </div>
    </div>
  );
}
