import { Award, CheckCircle2, ShieldCheck } from "@/components/ui/icons.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Pagination } from "@/components/shared/Pagination.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";
import "./certificate-issuance.css";

const fieldClassName =
  "w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-60";

const id = (value) =>
  typeof value === "string" ? value : (value?.id ?? value?._id ?? "");

export function CertificateIssuancePanel({
  courses,
  learners,
  courseId,
  traineeId,
  coursePage,
  learnerPage,
  isPending,
  onCourseChange,
  onTraineeChange,
  onCoursePageChange,
  onLearnerPageChange,
  onIssue
}) {
  const courseItems = courses.data?.items ?? [];
  const learnerItems = learners.data?.items ?? [];
  const hasCourse = Boolean(courseId);
  const hasLearner = Boolean(traineeId);

  return (
    <section
      className="certificate-issuance-section"
      aria-labelledby="certificate-issuance-title"
    >
      <Card className="certificate-issuance-card overflow-hidden p-0">
        <header className="certificate-issuance-header">
          <div className="certificate-issuance-heading">
            <span className="certificate-issuance-icon">
              <Award size={21} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="certificate-issuance-eyebrow">
                Certificate issuance
              </p>
              <h2 id="certificate-issuance-title">
                Issue a course certificate
              </h2>
              <p className="certificate-issuance-description">
                Choose a course and learner. Ascendra checks completion and
                assessment eligibility before issuing the credential.
              </p>
            </div>
          </div>

          <span className="certificate-issuance-trust">
            <ShieldCheck size={16} aria-hidden="true" />
            Eligibility checked at issue time
          </span>
        </header>

        <div className="certificate-issuance-content">
          <div className="certificate-issuance-fields">
            <section
              className={`certificate-issuance-step ${hasCourse ? "is-complete" : "is-current"}`}
              aria-label="Step 1: Select a course"
            >
              <div className="certificate-issuance-step-heading">
                <span className="certificate-issuance-number">
                  {hasCourse ? (
                    <CheckCircle2 size={17} aria-hidden="true" />
                  ) : (
                    "01"
                  )}
                </span>
                <div className="min-w-0">
                  <p className="certificate-issuance-step-kicker">Step 1</p>
                  <label
                    htmlFor="certificate-course"
                    className="certificate-issuance-step-title"
                  >
                    Select a course
                  </label>
                </div>
                <span className="certificate-issuance-step-state">
                  {hasCourse ? "Selected" : "Start here"}
                </span>
              </div>

              <p className="certificate-issuance-step-description">
                Choose the completed course for this credential.
              </p>
              <select
                id="certificate-course"
                className={fieldClassName}
                value={courseId}
                onChange={(event) => onCourseChange(event.target.value)}
              >
                <option value="">Choose a course</option>
                {courseItems.map((course) => (
                  <option key={id(course)} value={id(course)}>
                    {course.title}
                  </option>
                ))}
              </select>

              <QueryState
                query={courses}
                label="Loading course options"
                variant="certificateCourseRows"
                rows={2}
              >
                {courses.data?.pagination && (
                  <Pagination
                    page={coursePage}
                    {...courses.data.pagination}
                    onChange={onCoursePageChange}
                    busy={courses.isFetching}
                  />
                )}
              </QueryState>
            </section>

            <section
              className={`certificate-issuance-step ${!hasCourse ? "is-locked" : hasLearner ? "is-complete" : "is-current"}`}
              aria-label="Step 2: Select an enrolled learner"
            >
              <div className="certificate-issuance-step-heading">
                <span className="certificate-issuance-number">
                  {hasLearner ? (
                    <CheckCircle2 size={17} aria-hidden="true" />
                  ) : (
                    "02"
                  )}
                </span>
                <div className="min-w-0">
                  <p className="certificate-issuance-step-kicker">Step 2</p>
                  <label
                    htmlFor="certificate-learner"
                    className="certificate-issuance-step-title"
                  >
                    Select a learner
                  </label>
                </div>
                <span className="certificate-issuance-step-state">
                  {hasLearner
                    ? "Selected"
                    : hasCourse
                      ? "Next step"
                      : "After course"}
                </span>
              </div>

              <p className="certificate-issuance-step-description">
                {hasCourse
                  ? "Only enrolled learners are available."
                  : "Choose a course first to load enrolled learners."}
              </p>
              <select
                id="certificate-learner"
                className={fieldClassName}
                value={traineeId}
                onChange={(event) => onTraineeChange(event.target.value)}
                disabled={!hasCourse}
              >
                <option value="">
                  {hasCourse
                    ? "Choose an enrolled learner"
                    : "Choose a course first"}
                </option>
                {learnerItems.map((enrollment) => (
                  <option key={id(enrollment)} value={id(enrollment.trainee)}>
                    {enrollment.trainee?.firstName}{" "}
                    {enrollment.trainee?.lastName} ·{" "}
                    {enrollment.status?.replaceAll("_", " ")}
                  </option>
                ))}
              </select>

              {hasCourse && (
                <QueryState
                  query={learners}
                  label="Loading learner choices"
                  variant="certificateLearnerRows"
                  rows={2}
                >
                  {learners.data?.pagination && (
                    <Pagination
                      page={learnerPage}
                      {...learners.data.pagination}
                      onChange={onLearnerPageChange}
                      busy={learners.isFetching}
                    />
                  )}
                </QueryState>
              )}
            </section>
          </div>

          {hasCourse && learners.isSuccess && learnerItems.length === 0 && (
            <p className="certificate-issuance-empty">
              No enrolled learners on this page. Try another page or choose a
              different course.
            </p>
          )}
        </div>

        <footer className="certificate-issuance-footer">
          <p>
            <ShieldCheck size={16} aria-hidden="true" />
            {hasCourse && hasLearner
              ? "Ready to verify this learner's eligibility."
              : "Select a course and learner to continue."}
          </p>
          <Button
            onClick={onIssue}
            disabled={!hasCourse || !hasLearner}
            loading={isPending}
            className="min-h-12 w-full sm:w-auto sm:min-w-56"
          >
            <ShieldCheck size={16} aria-hidden="true" />
            Verify eligibility &amp; issue certificate
          </Button>
        </footer>
      </Card>
    </section>
  );
}
