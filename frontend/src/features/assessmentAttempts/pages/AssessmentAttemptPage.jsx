import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useLocation, useBeforeUnload } from "react-router";
import { StudyNavigationGuard } from "@/features/enrollments/components/StudyNavigationGuard.jsx";
import { useDraftNavigationStore } from "@/stores/draftNavigation.store.js";
import { useAssessment } from "@/features/assessments/hooks/useAssessments.js";
import { requestConfirmation } from "@/lib/ui/confirmationQueue.js";

import { Badge } from "@/components/ui/Badge.jsx";
import { ArrowLeft } from "@/components/ui/icons.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { SectionSkeleton } from "@/components/shared/ContentSkeleton.jsx";

import { useOrganizationStore } from "@/stores/organization.store.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";

import {
  useAssessmentAttempt,
  useStartAssessmentAttempt,
  useSaveAssessmentAnswers,
  useSubmitAssessmentAttempt
} from "@/features/assessmentAttempts/hooks/useAssessmentAttempts.js";

function formatDuration(milliseconds) {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return [hours, minutes, seconds]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}

function getErrorMessage(error) {
  return (
    error?.response?.data?.message ??
    error?.message ??
    "Something went wrong. Please try again."
  );
}

/**
 * Trainee-facing assessment attempt workspace.
 *
 * The backend owns attempt lifecycle, expiry, answer validation and grading.
 * This page manages answer selection and sends it through the authenticated,
 * organisation-scoped API.
 */
export function AssessmentAttemptPage({ assessmentId: assessmentIdProp }) {
  const params = useParams();
  const assessmentId = assessmentIdProp ?? params.assessmentId;
  const organizationId = useOrganizationStore(
    (state) => state.selectedOrganizationId
  );
  if (!/^[a-f\d]{24}$/i.test(assessmentId ?? ""))
    return (
      <Card>
        <p role="alert" className="text-destructive text-sm">
          This assessment link is invalid. Open an assessment from your course
          list.
        </p>
      </Card>
    );
  return (
    <AssessmentAttemptContent
      key={`${organizationId}:${assessmentId}`}
      assessmentId={assessmentId}
    />
  );
}

function AssessmentAttemptContent({ assessmentId }) {
  const organizationId = useOrganizationStore(
    (state) => state.selectedOrganizationId
  );

  const { role, isPending: membershipLoading } =
    useCurrentOrganizationMembership();

  const [attemptId, setAttemptId] = useState("");
  const [answerOverrides, setAnswerOverrides] = useState({
    attemptId: null,
    answers: {}
  });
  const [currentTime, setCurrentTime] = useState(0);
  const [pageError, setPageError] = useState("");
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [saveMessage, setSaveMessage] = useState("");
  const saveInFlight = useRef(null),
    autosave = useRef(null),
    flush = useRef(null),
    savedAttempt = useRef(null);
  const { pathname } = useLocation();
  const details = useAssessment({
    organizationId,
    assessmentId,
    enabled: Boolean(organizationId && role === "trainee" && !attemptId)
  });

  const startMutation = useStartAssessmentAttempt();
  const saveMutation = useSaveAssessmentAnswers();
  const submitMutation = useSubmitAssessmentAttempt();

  const attemptQuery = useAssessmentAttempt({
    organizationId,
    attemptId,
    enabled: Boolean(organizationId && attemptId)
  });

  const attempt = attemptQuery.data;
  const attemptRecordId = attempt?._id ?? attempt?.id;
  const snapshot = attempt?.assessmentSnapshot;
  const questions = snapshot?.questions ?? [];

  const isInProgress = attempt?.status === "in_progress";
  const isEvaluated = attempt?.status === "evaluated";
  const isExpired = attempt?.status === "expired";

  const isBusy =
    startMutation.isPending ||
    saveMutation.isPending ||
    submitMutation.isPending;

  const savedAnswers = useMemo(() => {
    const result = {};

    for (const answer of attempt?.answers ?? []) {
      result[answer.questionId] = answer.selectedOptionId;
    }

    return result;
  }, [attempt?.answers]);
  const answers = {
    ...savedAnswers,
    ...(answerOverrides.attemptId === attemptRecordId
      ? answerOverrides.answers
      : {})
  };
  const expiryTime = attempt?.expiresAt
    ? new Date(attempt.expiresAt).getTime()
    : null;
  const remainingMilliseconds =
    isInProgress && currentTime > 0 && Number.isFinite(expiryTime)
      ? Math.max(0, expiryTime - currentTime)
      : null;
  const isReadOnly = !isInProgress || isExpired || remainingMilliseconds === 0;
  const protectAttemptExit =
    !isReadOnly ||
    Boolean(
      attemptId && !attempt && startMutation.data?.status === "in_progress"
    );
  const dirty =
    isInProgress &&
    Object.entries(
      answerOverrides.attemptId === attemptRecordId
        ? answerOverrides.answers
        : {}
    ).some(([id, value]) => value !== (savedAnswers[id] ?? null));
  useEffect(() => {
    if (
      attempt &&
      (!savedAttempt.current ||
        (attempt.answerRevision ?? 0) >=
          (savedAttempt.current.answerRevision ?? 0))
    ) {
      savedAttempt.current = attempt;
    }
  }, [attempt]);
  useBeforeUnload(
    useCallback(
      (event) => {
        if (protectAttemptExit || dirty) {
          event.preventDefault();
          event.returnValue = "";
        }
      },
      [dirty, protectAttemptExit]
    )
  );

  /**
   * Displays a countdown based on the server-generated expiry timestamp.
   * Backend expiry checks remain authoritative.
   */
  useEffect(() => {
    if (!isInProgress || !Number.isFinite(expiryTime)) {
      return undefined;
    }

    const updateClock = () => setCurrentTime(Date.now());
    const timeoutId = window.setTimeout(updateClock, 0);
    const intervalId = window.setInterval(updateClock, 1000);

    return () => {
      window.clearTimeout(timeoutId);
      window.clearInterval(intervalId);
    };
  }, [isInProgress, expiryTime]);

  async function handleStartAttempt() {
    setPageError("");

    try {
      const result = await startMutation.mutateAsync({
        organizationId,
        assessmentId
      });

      // Backend lean documents expose MongoDB's `_id`, not an `id` virtual.
      const createdAttemptId = result?._id ?? result?.id;

      if (!createdAttemptId) {
        throw new Error(
          "The server started the attempt but did not return its identifier."
        );
      }

      setAttemptId(createdAttemptId);
    } catch (error) {
      setPageError(getErrorMessage(error));
    }
  }

  function handleAnswerChange(questionId, selectedOptionId) {
    setSaveMessage("");
    setAnswerOverrides((current) => {
      const currentAnswers =
        current.attemptId === attemptRecordId ? current.answers : {};

      return {
        attemptId: attemptRecordId,
        answers: {
          ...currentAnswers,
          [questionId]: selectedOptionId
        }
      };
    });
  }

  function buildAnswerPayload() {
    return questions.map((question) => ({
      questionId: question.questionId,
      selectedOptionId: answers[question.questionId] ?? null
    }));
  }

  async function handleSaveAnswers() {
    if (saveInFlight.current) return saveInFlight.current;
    if (!attemptRecordId || !isInProgress) return attempt;
    const currentAnswers = buildAnswerPayload();
    const currentAttempt = savedAttempt.current ?? attempt;
    const savedAnswerByQuestion = new Map(
      (currentAttempt?.answers ?? []).map((answer) => [
        answer.questionId,
        answer.selectedOptionId ?? null
      ])
    );
    const hasUnsavedAnswers = currentAnswers.some(
      (answer) =>
        (answer.selectedOptionId ?? null) !==
        (savedAnswerByQuestion.get(answer.questionId) ?? null)
    );
    if (!hasUnsavedAnswers) return currentAttempt;
    setPageError("");
    const operation = saveMutation
      .mutateAsync({
        organizationId,
        attemptId: attemptRecordId,
        answers: currentAnswers,
        expectedRevision: currentAttempt.answerRevision ?? 0
      })
      .then((result) => {
        savedAttempt.current = result;
        setAnswerOverrides({ attemptId: attemptRecordId, answers: {} });
        setSaveMessage("All answers saved.");
        return result;
      })
      .catch((error) => {
        setPageError(getErrorMessage(error));
        throw error;
      })
      .finally(() => {
        saveInFlight.current = null;
      });
    saveInFlight.current = operation;
    return operation;
  }

  async function handleSubmitAttempt() {
    if (!attemptRecordId || !isInProgress) return;

    const unansweredCount = questions.filter(
      (question) => !answers[question.questionId]
    ).length;

    const confirmationMessage = unansweredCount
      ? `You have ${unansweredCount} unanswered question(s). Submit anyway? You cannot change answers after submission.`
      : "Submit this assessment? You cannot change your answers after submission.";

    const confirmed = await requestConfirmation({
      title: unansweredCount
        ? "Submit with unanswered questions?"
        : "Submit assessment?",
      description: confirmationMessage,
      confirmLabel: "Submit assessment",
      destructive: true
    });
    if (!confirmed) return;

    setPageError("");

    try {
      // Persist the latest local selections before the backend locks the attempt.
      await handleSaveAnswers();

      // The backend calculates and stores the score; no client score is sent.
      await submitMutation.mutateAsync({
        organizationId,
        attemptId: attemptRecordId
      });

      await attemptQuery.refetch();
    } catch (error) {
      setPageError(getErrorMessage(error));
      const recovered = await attemptQuery.refetch();
      if (recovered.data?.status === "evaluated") setPageError("");
    }
  }

  async function reloadSavedAnswers() {
    if (
      dirty &&
      !(await requestConfirmation({
        title: "Reload saved answers?",
        description:
          "Your unsaved answer selections will be discarded and replaced by the latest saved answers.",
        confirmLabel: "Reload saved answers",
        destructive: true
      }))
    )
      return;
    const result = await attemptQuery.refetch();
    if (result.error) return;
    setAnswerOverrides({ attemptId: attemptRecordId, answers: {} });
    setPageError("");
    setSaveMessage("Saved answers reloaded.");
  }

  const refetchAttempt = attemptQuery.refetch;
  useEffect(() => {
    const { setActiveAssessment } = useDraftNavigationStore.getState();
    setActiveAssessment(protectAttemptExit);
    return () => setActiveAssessment(false);
  }, [protectAttemptExit]);

  useEffect(() => {
    autosave.current = handleSaveAnswers;
    flush.current = dirty ? () => autosave.current() : null;
  });

  useEffect(() => {
    if (!protectAttemptExit) return;
    const save = () => flush.current?.();
    useDraftNavigationStore.getState().setStudyFlush(save);
    return () => {
      const navigation = useDraftNavigationStore.getState();
      if (navigation.flushStudy === save) navigation.setStudyFlush(null);
    };
  }, [protectAttemptExit]);
  useEffect(() => {
    if (!dirty || !isInProgress || isBusy || pageError) return;
    const timer = window.setTimeout(
      () => autosave.current?.().catch(() => {}),
      800
    );
    return () => window.clearTimeout(timer);
  }, [answerOverrides, dirty, isInProgress, isBusy, pageError]);
  useEffect(() => {
    if (remainingMilliseconds === 0 && isInProgress) refetchAttempt();
  }, [remainingMilliseconds, isInProgress, refetchAttempt]);

  const exitGuard = (
    <StudyNavigationGuard
      flush={flush}
      routePath={pathname}
      saveLabel="assessment answers"
      confirmBeforeLeave
      active={protectAttemptExit}
      hasPendingChanges={dirty}
    />
  );

  if (membershipLoading) {
    return (
      <Card>
        <p className="text-muted-foreground text-sm">
          Checking organisation access…
        </p>
      </Card>
    );
  }

  if (!organizationId) {
    return (
      <Card>
        <p className="text-muted-foreground text-sm">
          Select an organisation before accessing this assessment.
        </p>
      </Card>
    );
  }

  if (role !== "trainee") {
    return (
      <Card>
        <p className="text-muted-foreground text-sm">
          Only trainees can start and submit assessment attempts.
        </p>
      </Card>
    );
  }

  if (!assessmentId) {
    return (
      <Card>
        <p className="text-destructive text-sm">
          An assessment identifier is required.
        </p>
      </Card>
    );
  }

  if (attemptQuery.isLoading) {
    return (
      <>
        {exitGuard}
        <SectionSkeleton
          label="Loading your assessment attempt"
          variant="assessment"
        />
      </>
    );
  }

  if (
    attemptQuery.error &&
    (!attempt || [401, 403, 404].includes(attemptQuery.error.status))
  ) {
    return (
      <Card>
        <p className="text-destructive text-sm">
          {getErrorMessage(attemptQuery.error)}
        </p>
        <Button
          className="mt-3"
          variant="outline"
          onClick={() => attemptQuery.refetch()}
        >
          Retry
        </Button>
      </Card>
    );
  }

  if (attempt && !snapshot) {
    return (
      <Card>
        <p className="text-destructive text-sm">
          The assessment snapshot is unavailable for this attempt.
        </p>
      </Card>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl min-w-0 space-y-8 pb-10 sm:space-y-7">
      {exitGuard}
      <PageHeader
        eyebrow="Learning"
        title={snapshot?.title ?? details.data?.title ?? "Assessment attempt"}
        description={
          snapshot?.description ??
          details.data?.description ??
          "Complete the questions and submit your answers for evaluation."
        }
        actions={
          <Button asChild size="sm" variant="outline">
            <Link to="/workspace/assessments">
              <ArrowLeft size={16} aria-hidden="true" />
              Back to assessments
            </Link>
          </Button>
        }
      />

      {!attempt && (
        <Card className="space-y-4">
          <h2 className="font-semibold">Ready to begin?</h2>

          <p className="text-muted-foreground text-sm">
            Start a new attempt or resume your unfinished attempt. Your time
            limit continues while you are away.
          </p>
          {details.data && (
            <dl className="grid gap-3 text-sm sm:grid-cols-3">
              <div>
                <dt>Time limit</dt>
                <dd>{details.data.durationMinutes} minutes</dd>
              </div>
              <div>
                <dt>Maximum attempts</dt>
                <dd>{details.data.maxAttempts}</dd>
              </div>
              <div>
                <dt>Submission deadline</dt>
                <dd>
                  {details.data.closesAt
                    ? new Date(details.data.closesAt).toLocaleString()
                    : "No additional deadline"}
                </dd>
              </div>
            </dl>
          )}

          {pageError && (
            <p role="alert" className="text-destructive text-sm">
              {pageError}
            </p>
          )}

          <Button onClick={handleStartAttempt} disabled={isBusy}>
            {startMutation.isPending ? "Starting…" : "Start assessment"}
          </Button>
        </Card>
      )}

      {attempt && (
        <>
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  tone={
                    isEvaluated ? "success" : isExpired ? "danger" : "neutral"
                  }
                >
                  {attempt.status?.replaceAll("_", " ")}
                </Badge>

                <Badge tone="neutral">Attempt {attempt.attemptNumber}</Badge>

                <Badge tone="neutral">
                  Version {attempt.assessmentVersion}
                </Badge>
              </div>

              {isInProgress && (
                <div className="text-right">
                  <p className="text-muted-foreground text-xs">
                    Time remaining
                  </p>
                  <p
                    className={`font-mono text-lg font-semibold tabular-nums ${
                      remainingMilliseconds !== null &&
                      remainingMilliseconds <= 60_000
                        ? "text-destructive"
                        : "text-foreground"
                    }`}
                  >
                    {remainingMilliseconds === null
                      ? "—"
                      : formatDuration(remainingMilliseconds)}
                  </p>
                </div>
              )}
            </div>

            <div className="grid gap-3 text-sm sm:grid-cols-3">
              <div>
                <p className="text-muted-foreground">Total marks</p>
                <p className="font-semibold">
                  {snapshot.totalMarks ?? attempt.totalMarks ?? "—"}
                </p>
              </div>

              <div>
                <p className="text-muted-foreground">Questions</p>
                <p className="font-semibold">{questions.length}</p>
              </div>

              <div>
                <p className="text-muted-foreground">Passing percentage</p>
                <p className="font-semibold">
                  {snapshot.passingPercentage ?? "—"}%
                </p>
              </div>
            </div>

            {remainingMilliseconds === 0 && isInProgress && (
              <p className="text-destructive text-sm">
                The displayed deadline has passed. The backend will reject
                further answer changes or submission.
              </p>
            )}
          </Card>

          {isEvaluated && (
            <Card className="space-y-3">
              <h2 className="font-semibold">Assessment result</h2>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <p className="text-muted-foreground text-sm">Score</p>
                  <p className="text-2xl font-semibold">
                    {attempt.score ?? "—"} / {attempt.totalMarks ?? "—"}
                  </p>
                </div>

                <div>
                  <p className="text-muted-foreground text-sm">Percentage</p>
                  <p className="text-2xl font-semibold">
                    {attempt.percentage == null
                      ? "—"
                      : `${attempt.percentage}%`}
                  </p>
                </div>

                <div>
                  <p className="text-muted-foreground text-sm">Result</p>
                  <Badge
                    tone={
                      attempt.percentage >= (snapshot.passingPercentage ?? 40)
                        ? "success"
                        : "danger"
                    }
                  >
                    {attempt.percentage >= (snapshot.passingPercentage ?? 40)
                      ? "Passed"
                      : "Not passed"}
                  </Badge>
                </div>
              </div>
            </Card>
          )}

          {isEvaluated && attempt.review?.available && (
            <Card className="space-y-4">
              <h2 className="font-semibold">Answer review</h2>
              {questions.map((question, index) => {
                const feedback = attempt.review.questions?.find(
                  (item) => item.questionId === question.questionId
                );
                const selectedOption = question.options?.find(
                  (option) => option.optionId === feedback?.selectedOptionId
                );

                return (
                  <article
                    key={question.questionId}
                    className="border-border space-y-3 border-t pt-4 first:border-0 first:pt-0"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-medium">
                        Question {index + 1}: {question.questionText}
                      </h3>
                      <Badge
                        tone={
                          feedback?.isCorrect === true
                            ? "success"
                            : feedback?.isCorrect === false
                              ? "danger"
                              : "neutral"
                        }
                      >
                        {feedback?.isCorrect === true
                          ? "Correct"
                          : feedback?.isCorrect === false
                            ? "Incorrect"
                            : "Answer key unavailable"}
                      </Badge>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <p className="text-muted-foreground text-xs font-medium">
                          Your answer
                        </p>
                        <p className="mt-1 text-sm break-words">
                          {selectedOption?.text ?? "Unanswered"}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs font-medium">
                          Correct answer
                        </p>
                        <p className="mt-1 text-sm break-words">
                          {feedback?.correctOptionText ??
                            "The answer key was not recorded for this attempt."}
                        </p>
                      </div>
                    </div>
                    {feedback?.explanation ? (
                      <div>
                        <p className="text-muted-foreground text-xs font-medium">
                          Explanation
                        </p>
                        <p className="mt-1 text-sm leading-6 break-words whitespace-pre-wrap">
                          {feedback.explanation}
                        </p>
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </Card>
          )}

          {isExpired && (
            <Card>
              <p className="text-destructive text-sm">
                This assessment attempt has expired. Answers can no longer be
                changed or submitted.
              </p>
            </Card>
          )}

          {isInProgress && (
            <nav
              aria-label="Assessment question navigation"
              className="space-y-3"
            >
              <p className="text-sm">
                {questions.filter((q) => answers[q.questionId]).length} of{" "}
                {questions.length} answered
              </p>
              <div className="flex flex-wrap gap-2">
                {questions.map((q, index) => (
                  <Button
                    key={q.questionId}
                    size="sm"
                    variant={
                      index === currentQuestion ? "secondary" : "outline"
                    }
                    aria-label={`Go to question ${index + 1}${answers[q.questionId] ? ", answered" : ""}`}
                    aria-current={
                      index === currentQuestion ? "step" : undefined
                    }
                    onClick={() => setCurrentQuestion(index)}
                  >
                    {index + 1}
                    {answers[q.questionId] ? " ✓" : ""}
                  </Button>
                ))}
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  disabled={currentQuestion <= 0}
                  onClick={() => setCurrentQuestion(currentQuestion - 1)}
                >
                  Previous question
                </Button>
                <Button
                  variant="outline"
                  disabled={currentQuestion >= questions.length - 1}
                  onClick={() => setCurrentQuestion(currentQuestion + 1)}
                >
                  Next question
                </Button>
              </div>
            </nav>
          )}

          {questions.map(
            (question, index) =>
              (!isInProgress || index === currentQuestion) && (
                <Card key={question.questionId} className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h2 className="font-semibold">
                      {index + 1}. {question.questionText}
                    </h2>
                    <Badge tone="neutral">{question.marks} marks</Badge>
                  </div>

                  <fieldset
                    disabled={isReadOnly || isBusy}
                    className="space-y-2"
                  >
                    <legend className="sr-only">
                      Answers for question {index + 1}
                    </legend>

                    {question.options?.map((option) => (
                      <label
                        key={option.optionId}
                        className={`border-border has-[:focus-visible]:ring-ring/40 flex items-start gap-3 rounded-xl border p-3.5 transition-colors has-[:focus-visible]:ring-2 ${
                          answers[question.questionId] === option.optionId
                            ? "border-primary bg-primary/5"
                            : ""
                        } ${
                          isReadOnly || isBusy
                            ? "cursor-default"
                            : "hover:bg-muted/50 cursor-pointer"
                        }`}
                      >
                        <input
                          type="radio"
                          name={`answer-${question.questionId}`}
                          value={option.optionId}
                          checked={
                            answers[question.questionId] === option.optionId
                          }
                          onChange={() =>
                            handleAnswerChange(
                              question.questionId,
                              option.optionId
                            )
                          }
                          className="accent-primary mt-1 size-4"
                        />
                        <span className="text-foreground text-sm">
                          {option.text}
                        </span>
                      </label>
                    ))}
                  </fieldset>
                  {isInProgress && (
                    <Button
                      variant="ghost"
                      disabled={
                        isReadOnly || isBusy || !answers[question.questionId]
                      }
                      onClick={() =>
                        handleAnswerChange(question.questionId, null)
                      }
                    >
                      Clear answer
                    </Button>
                  )}
                </Card>
              )
          )}

          {pageError && (
            <p
              role="alert"
              className="border-destructive/30 bg-destructive/10 text-destructive rounded-md border p-3 text-sm"
            >
              {pageError}
            </p>
          )}

          {isInProgress && (
            <Card className="flex flex-wrap items-center justify-between gap-3">
              <p
                role="status"
                aria-live="polite"
                className="text-muted-foreground text-sm"
              >
                {isBusy
                  ? "Saving or submitting…"
                  : dirty
                    ? "Unsaved selections. Answers save automatically while you work."
                    : saveMessage ||
                      "Your saved answers will resume on this attempt."}{" "}
                Submission permanently ends this attempt.
              </p>

              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  onClick={() => handleSaveAnswers().catch(() => {})}
                  disabled={isBusy || isReadOnly}
                >
                  {saveMutation.isPending ? "Saving…" : "Save answers"}
                </Button>

                <Button
                  variant="outline"
                  onClick={reloadSavedAnswers}
                  disabled={isBusy}
                >
                  Reload saved answers
                </Button>
                <Button
                  onClick={handleSubmitAttempt}
                  disabled={isBusy || isReadOnly}
                >
                  {submitMutation.isPending
                    ? "Submitting…"
                    : "Submit assessment"}
                </Button>
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
