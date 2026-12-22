import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { createFeedbackSchema } from "@/features/feedback/schemas/feedback.schema.js";
import {
  useSubmitCourseFeedback,
  useUpdateFeedbackContent
} from "@/features/feedback/hooks/useFeedback.js";

/**
 * Allows a trainee to submit a course review or edit their existing review.
 *
 * The parent supplies the course and organisation context. The backend
 * independently verifies the trainee's membership, completed enrolment
 * one-feedback-per-course rule, and ownership of existing reviews.
 */
export function CourseFeedbackForm({
  organizationId,
  courseId,
  feedback,
  onSubmitted,
  onCancel
}) {
  const [rating, setRating] = useState(String(feedback?.rating ?? 5));
  const [comment, setComment] = useState(feedback?.comment ?? "");

  const createFeedback = useSubmitCourseFeedback();
  const editFeedback = useUpdateFeedbackContent();
  const submitFeedback = feedback ? editFeedback : createFeedback;

  const handleSubmit = async (event) => {
    event.preventDefault();

    const parsed = createFeedbackSchema.safeParse({
      rating: Number(rating),
      comment
    });

    if (!parsed.success) {
      toast.error(
        parsed.error.issues[0]?.message ?? "Please check your feedback."
      );
      return;
    }

    try {
      await submitFeedback.mutateAsync({
        organizationId,
        courseId,
        ...(feedback ? { feedbackId: feedback.id ?? feedback._id } : {}),
        payload: parsed.data
      });

      setRating("5");
      setComment("");
      toast.success(
        feedback
          ? "Your feedback has been updated."
          : "Your feedback has been submitted."
      );
      onSubmitted?.();
    } catch (error) {
      toast.error(
        error?.response?.data?.message ??
          "Unable to submit feedback. Please try again."
      );
    }
  };

  if (!organizationId || (!courseId && !feedback)) {
    return null;
  }

  return (
    <Card className="space-y-4">
      <div>
        <h2 className="text-foreground text-base font-semibold">
          {feedback ? "Edit your review" : "Share your course feedback"}
        </h2>
        <p className="text-muted-foreground mt-1 text-sm">
          {feedback
            ? "Update your rating and comment. Your review's visibility is managed by the organisation."
            : "Rate your learning experience and optionally leave a comment."}
        </p>
      </div>

      <form className="space-y-4" onSubmit={handleSubmit}>
        <div className="space-y-2">
          <label
            className="text-foreground block text-sm font-medium"
            htmlFor="course-feedback-rating"
          >
            Overall rating
          </label>

          <select
            id="course-feedback-rating"
            className="border-input bg-background text-foreground focus-visible:ring-ring w-full rounded-md border px-3 py-2 text-sm outline-none focus-visible:ring-2"
            value={rating}
            onChange={(event) => setRating(event.target.value)}
            disabled={submitFeedback.isPending}
          >
            <option value="5">5 — Excellent</option>
            <option value="4">4 — Very good</option>
            <option value="3">3 — Good</option>
            <option value="2">2 — Fair</option>
            <option value="1">1 — Poor</option>
          </select>
        </div>

        <div className="space-y-2">
          <label
            className="text-foreground block text-sm font-medium"
            htmlFor="course-feedback-comment"
          >
            Comment{" "}
            <span className="text-muted-foreground font-normal">
              (optional)
            </span>
          </label>

          <textarea
            id="course-feedback-comment"
            className="border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-ring min-h-28 w-full resize-y rounded-md border px-3 py-2 text-sm outline-none focus-visible:ring-2"
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            maxLength={2000}
            placeholder="What worked well? What could be improved?"
            disabled={submitFeedback.isPending}
          />

          <p className="text-muted-foreground text-right text-xs">
            {comment.length}/2000
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={submitFeedback.isPending}>
            {submitFeedback.isPending
              ? "Saving..."
              : feedback
                ? "Save review"
                : "Submit feedback"}
          </Button>
          {onCancel && (
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={submitFeedback.isPending}
            >
              Cancel editing
            </Button>
          )}
        </div>
      </form>
    </Card>
  );
}
