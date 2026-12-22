import { useState } from "react";
import { MemberIdentity } from "@/components/shared/MemberIdentity.jsx";
import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { SectionSkeleton } from "@/components/shared/ContentSkeleton.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { useAuthStore } from "@/stores/auth.store.js";
import { useFeedback } from "../hooks/useFeedback.js";
import { CourseFeedbackForm } from "./CourseFeedbackForm.jsx";

const idOf = (value) =>
  typeof value === "string" ? value : (value?.id ?? value?._id);

/** Read and edit one review; the author may change content while moderation remains read-only. */
export function FeedbackReviewPanel({
  organizationId,
  feedbackId,
  record,
  role,
  initialEditing,
  onClose
}) {
  const [editing, setEditing] = useState(initialEditing);
  const viewer = useAuthStore((state) => state.user?.id ?? state.user?._id);
  const query = useFeedback({ organizationId, feedbackId });
  const review = query.data;
  const canEdit =
    role === "trainee" &&
    viewer &&
    String(idOf(review?.trainee)) === String(viewer);
  const course =
    typeof review?.course === "object" ? review.course : record?.course;
  const person = (key) =>
    typeof review?.[key] === "object"
      ? review[key]
      : (record?.[key] ?? review?.[key]);
  return (
    <ResponsivePanel
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={editing ? "Edit your review" : "Feedback details"}
      description={course?.title ?? "Your course rating and written feedback."}
      protectChanges={editing}
    >
      {query.isPending ? (
        <SectionSkeleton
          label="Loading feedback details"
          variant="feedbackDetails"
        />
      ) : query.isError ? (
        <div className="space-y-3">
          <p role="alert" className="text-destructive text-sm">
            {query.error?.message || "Unable to load feedback details."}
          </p>
          <Button variant="outline" onClick={() => query.refetch()}>
            Retry
          </Button>
        </div>
      ) : (
        review &&
        (editing && canEdit ? (
          <CourseFeedbackForm
            key={`${feedbackId}:${review.updatedAt}`}
            organizationId={organizationId}
            feedback={review}
            onSubmitted={onClose}
            onCancel={() => setEditing(false)}
          />
        ) : (
          <div className="space-y-5">
            <div className="bg-muted/20 rounded-xl p-4">
              <p className="text-muted-foreground text-xs">Overall rating</p>
              <p className="text-foreground mt-1 text-3xl font-semibold tabular-nums">
                {review.rating}
                <span className="text-muted-foreground text-lg"> / 5</span>
              </p>
            </div>
            <section>
              <h3 className="text-foreground text-sm font-semibold">
                {role === "trainee" ? "Your review" : "Written review"}
              </h3>
              <p className="text-muted-foreground mt-2 text-sm leading-6 break-words whitespace-pre-wrap">
                {review.comment || "No written comment."}
              </p>
            </section>
            <dl className="border-border grid gap-4 border-t pt-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground text-xs">Course</dt>
                <dd className="mt-1 break-words">
                  {course?.title || "Course title unavailable"}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground text-xs">Visibility</dt>
                <dd className="mt-1">
                  {review.status === "hidden"
                    ? "Hidden by organisation"
                    : "Submitted"}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground text-xs">Submitted by</dt>
                <dd className="mt-1">
                  <MemberIdentity
                    member={person("trainee")}
                    fallback="Name unavailable"
                  />
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground text-xs">Trainer</dt>
                <dd className="mt-1">
                  <MemberIdentity
                    member={person("trainer")}
                    fallback="Name unavailable"
                  />
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground text-xs">Submitted</dt>
                <dd className="mt-1">
                  {review.createdAt
                    ? new Date(review.createdAt).toLocaleString()
                    : "Not recorded"}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground text-xs">Last updated</dt>
                <dd className="mt-1">
                  {review.updatedAt
                    ? new Date(review.updatedAt).toLocaleString()
                    : "Not recorded"}
                </dd>
              </div>
            </dl>
            {canEdit && (
              <Button onClick={() => setEditing(true)}>Edit review</Button>
            )}
            {review.status === "hidden" && role === "trainee" && (
              <p className="text-muted-foreground text-xs leading-5">
                Editing this review does not change the visibility set by your
                organisation.
              </p>
            )}
          </div>
        ))
      )}
    </ResponsivePanel>
  );
}
