import { Card } from "@/components/ui/Card.jsx";
import { BookOpen } from "@/components/ui/icons.jsx";

/** Shared identity, body and aligned action area for courses in any workspace. */
export function CourseCard({
  label,
  status,
  title,
  description,
  children,
  actions
}) {
  return (
    <Card className="flex h-full flex-col gap-4 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-lg">
            <BookOpen size={19} aria-hidden="true" />
          </span>
          <span className="text-muted-foreground text-xs leading-5 font-medium">
            {label}
          </span>
        </div>
        {status}
      </div>
      <div className="min-w-0">
        <h3 className="text-foreground text-base leading-snug font-semibold tracking-tight">
          {title}
        </h3>
        {description && (
          <p className="text-muted-foreground mt-2 line-clamp-3 text-sm leading-relaxed">
            {description}
          </p>
        )}
      </div>
      {children}
      {actions && (
        <div className="border-border mt-auto flex min-w-0 flex-wrap items-center gap-2 border-t pt-4">
          {actions}
        </div>
      )}
    </Card>
  );
}

export function CourseFact({ icon: Icon, children }) {
  return (
    <div className="text-muted-foreground flex min-w-0 items-start gap-2 text-sm leading-5">
      <Icon
        size={15}
        className="text-secondary mt-0.5 shrink-0"
        aria-hidden="true"
      />
      <span className="min-w-0">{children}</span>
    </div>
  );
}
