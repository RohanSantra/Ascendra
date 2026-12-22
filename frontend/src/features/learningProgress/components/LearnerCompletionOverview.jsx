import { Link } from "react-router";
import {
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Flag
} from "@/components/ui/icons.jsx";
import { useCompletion } from "@/features/courses/hooks/useCurriculum.js";
import { QueryState } from "@/components/shared/QueryState.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";

/** Reports assigned-curriculum completion separately from raw resource activity. */
export function LearnerCompletionOverview({
  organizationId,
  courseId,
  enrollmentStatus,
  onViewHistory
}) {
  const query = useCompletion(organizationId, courseId);
  const data = query.data;
  const required = (data?.lessons ?? []).filter(
    (lesson) => lesson.required !== false
  );
  const completedRequired = required.filter((lesson) => lesson.complete).length;
  const pending = data?.pendingAssessments?.length ?? 0;
  const percentage = Number.isFinite(data?.completionPercentage)
    ? Math.max(0, Math.min(100, data.completionPercentage))
    : 0;
  const completed = enrollmentStatus === "completed";
  const hasCurriculum = data?.curriculumVersion != null;
  return (
    <QueryState
      query={query}
      label="Loading course completion..."
      variant="courseCompletionMetrics"
    >
      {data && (
        <div className="space-y-5">
          <Card className="border-primary/15 from-primary/5 to-card space-y-5 bg-gradient-to-br">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-primary text-xs font-semibold tracking-wide uppercase">
                  {hasCurriculum
                    ? "Your course requirements"
                    : "Resource-based course progress"}
                </p>
                <h2 className="text-foreground mt-1 text-xl font-semibold">
                  {completed
                    ? "Course completed"
                    : data.eligible
                      ? "Requirements met"
                      : "Keep your learning moving"}
                </h2>
                <p className="text-muted-foreground mt-2 max-w-[65ch] text-sm leading-6">
                  {completed
                    ? "Open your course to revisit available lessons."
                    : !hasCurriculum
                      ? "This course does not yet have a published curriculum. Lesson progress is based on its active learning resources."
                      : data.eligible
                        ? "You have met the required lessons and assessments. Open your course to finish the completion process."
                        : "Complete the required lessons and assessments in your course. Optional lessons contribute to lesson progress."}
                </p>
              </div>
              {data.curriculumVersion != null && (
                <Badge tone="neutral">
                  Your curriculum: version {data.curriculumVersion}
                </Badge>
              )}
            </div>
            <div>
              <div className="mb-2 flex items-end justify-between gap-3">
                <span className="text-muted-foreground text-sm">
                  Lesson progress
                </span>
                <span className="text-foreground text-2xl font-semibold tabular-nums">
                  {percentage}%
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="Lesson completion"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percentage}
                className="bg-muted h-2.5 overflow-hidden rounded-full"
              >
                <div
                  className="bg-primary h-full rounded-full"
                  style={{ width: `${percentage}%` }}
                />
              </div>
              <p className="text-muted-foreground mt-2 text-xs">
                {data.completedLessons ?? 0} of {data.totalLessons ?? 0} lessons
                completed
              </p>
            </div>
          </Card>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              {
                title: "Required lessons",
                value: `${completedRequired} / ${required.length}`,
                detail: "Required lessons finished",
                icon: BookOpen
              },
              {
                title: "Assessments remaining",
                value: pending,
                detail: "Required assessments still to pass",
                icon: ClipboardCheck
              },
              {
                title: "Course status",
                value: completed
                  ? "Completed"
                  : enrollmentStatus === "in_progress"
                    ? "In progress"
                    : "Enrolled",
                detail: completed
                  ? "Enrollment completed"
                  : "Finish required lessons and assessments in your course",
                icon: Flag
              }
            ].map(({ title, value, detail, icon: Icon }) => (
              <Card key={title} className="min-w-0">
                <div className="text-muted-foreground flex items-center gap-2 text-xs">
                  <Icon size={16} aria-hidden="true" />
                  {title}
                </div>
                <p className="text-foreground mt-3 text-xl font-semibold tabular-nums">
                  {value}
                </p>
                <p className="text-muted-foreground mt-2 text-xs leading-5">
                  {detail}
                </p>
              </Card>
            ))}
          </div>
          <Card className="space-y-4">
            <div className="flex items-center gap-2">
              <CheckCircle2
                className="text-primary"
                size={18}
                aria-hidden="true"
              />
              <h2 className="text-foreground font-semibold">Your next steps</h2>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <Button asChild className="w-full sm:w-auto">
                <Link to={`/workspace/study/${courseId}`}>Continue course</Link>
              </Button>
              {pending > 0 && (
                <Button asChild variant="outline" className="w-full sm:w-auto">
                  <Link to={`/workspace/assessments?courseId=${courseId}`}>
                    Open required assessments
                  </Link>
                </Button>
              )}
              <Button
                variant="outline"
                className="w-full sm:w-auto"
                onClick={onViewHistory}
              >
                View activity history
              </Button>
            </div>
            <p className="text-muted-foreground text-xs leading-6">
              {hasCurriculum
                ? "This view follows your assigned curriculum. Resource activity is shown separately; it does not replace required lesson and assessment completion."
                : "Your organisation can publish a curriculum to define the course completion and certificate requirements."}
            </p>
          </Card>
        </div>
      )}
    </QueryState>
  );
}
