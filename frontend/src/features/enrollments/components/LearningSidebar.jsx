import { Link } from "react-router";
import {
  ArrowRight,
  ArrowUpRight,
  Award,
  BookOpen,
  Sparkles
} from "@/components/ui/icons.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { UpcomingActivities } from "@/features/calendar/UpcomingActivities.jsx";

/** Consistent header, content and footer spacing for the learning overview's supporting panels. */
function LearningPanel({
  title,
  description,
  icon: Icon,
  children,
  href,
  action
}) {
  return (
    <Card className="flex min-w-0 flex-col overflow-hidden rounded-xl p-0">
      <div className="border-border bg-muted/20 flex items-start gap-3 border-b p-4 sm:p-5">
        <span className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-lg">
          <Icon size={18} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="text-foreground text-sm font-semibold">{title}</h2>
          <p className="text-muted-foreground mt-1 max-w-[40ch] text-xs leading-5">
            {description}
          </p>
        </div>
      </div>
      <div className="min-w-0 flex-1 p-4 sm:p-5">{children}</div>
      <div className="border-border border-t p-3">
        <Button
          asChild
          variant="ghost"
          className="min-h-11 w-full justify-between text-sm"
        >
          <Link to={href}>
            {action}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </Card>
  );
}

/** Supporting information stays secondary to enrolled courses, and stacks naturally on smaller screens. */
export function LearningSidebar({ certificates = [], discoverable = [] }) {
  return (
    <aside
      aria-label="Learning highlights"
      className="grid min-w-0 gap-5 md:grid-cols-2 xl:grid-cols-1"
    >
      <div className="min-w-0 md:col-span-2 xl:col-span-1">
        <UpcomingActivities compact />
      </div>
      <LearningPanel
        title="Recent certificates"
        description="Recognition for the learning you have completed."
        icon={Award}
        href="/workspace/certificates"
        action="View all certificates"
      >
        {certificates.length ? (
          <ul className="divide-border divide-y">
            {certificates.slice(0, 3).map((item, index) => (
              <li
                key={item.id ?? item._id ?? index}
                className="flex min-w-0 items-start gap-3 py-3 first:pt-0 last:pb-0"
              >
                <Award
                  size={17}
                  aria-hidden="true"
                  className="text-primary mt-0.5 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-foreground text-sm leading-6 font-medium break-words">
                    {item.courseTitle || "Completed course"}
                  </p>
                  {item.number && (
                    <p className="text-muted-foreground mt-1 font-mono text-xs leading-5 break-all">
                      {item.number}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="bg-muted/30 rounded-lg p-4">
            <p className="text-foreground text-sm font-medium">
              Your first certificate starts here
            </p>
            <p className="text-muted-foreground mt-2 text-xs leading-6">
              Complete your course requirements to earn a certificate. Your
              achievements will appear here.
            </p>
          </div>
        )}
      </LearningPanel>
      <LearningPanel
        title="Explore training"
        description="Published courses you can explore next."
        icon={Sparkles}
        href="/workspace/course-catalogue"
        action="Browse course catalogue"
      >
        {discoverable.length ? (
          <ul className="space-y-2">
            {discoverable.slice(0, 4).map((item, index) => {
              const id = item.id ?? item._id;
              return (
                <li key={id ?? index}>
                  {id ? (
                    <Link
                      to={`/workspace/course-catalogue/${id}`}
                      className="group border-border hover:border-primary/30 hover:bg-primary/5 focus-visible:ring-ring flex min-h-14 min-w-0 items-center gap-3 rounded-lg border p-3 outline-none focus-visible:ring-2"
                    >
                      <BookOpen
                        size={17}
                        aria-hidden="true"
                        className="text-primary shrink-0"
                      />
                      <span className="text-foreground min-w-0 flex-1 text-sm leading-6 font-medium break-words">
                        {item.title || "Course title unavailable"}
                      </span>
                      <ArrowUpRight
                        size={16}
                        aria-hidden="true"
                        className="text-muted-foreground shrink-0"
                      />
                    </Link>
                  ) : (
                    <p className="text-muted-foreground text-sm">
                      {item.title || "Course preview unavailable"}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="bg-muted/30 rounded-lg p-4">
            <p className="text-foreground text-sm font-medium">
              You are up to date
            </p>
            <p className="text-muted-foreground mt-2 text-xs leading-6">
              New training will appear here when your organisation publishes it.
              You can still browse the course catalogue.
            </p>
          </div>
        )}
      </LearningPanel>
    </aside>
  );
}
