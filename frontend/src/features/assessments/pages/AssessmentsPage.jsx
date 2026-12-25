import { confirmAction } from "@/lib/ui/confirmationQueue.js";
import { toast } from "sonner";
import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { QuestionBankPanel } from "@/features/assessments/QuestionBankPanel.jsx";
import { QuestionnairesPanel } from "@/features/assessments/QuestionnairesPanel.jsx";
import { UnsavedChangesGuard } from "@/components/shared/UnsavedChangesGuard.jsx";
import { useDraftNavigationStore } from "@/stores/draftNavigation.store.js";
import { useSearchParams } from "react-router";

import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import {
  Archive,
  CheckCircle2,
  CircleAlert,
  ClipboardCheck,
  ClipboardList,
  FileEdit,
  Plus
} from "@/components/ui/icons.jsx";

import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { DataToolbar } from "@/components/shared/DataToolbar.jsx";
import { DataTable } from "@/components/shared/DataTable.jsx";
import { TableActionsMenu } from "@/components/shared/TableActionsMenu.jsx";
import {
  SectionSkeleton,
  TableSkeleton
} from "@/components/shared/ContentSkeleton.jsx";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";

import { useOrganizationStore } from "@/stores/organization.store.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";

import { useCourses } from "@/features/courses/hooks/useCourses.js";
import { useMyCourseEnrollments } from "@/features/courseMaterials/hooks/useMyCourseEnrollments.js";

import {
  useAssessments,
  useAssessment,
  useCreateAssessment,
  useUpdateAssessment,
  usePublishAssessment,
  useCreateAssessmentVersion,
  useArchiveAssessment
} from "@/features/assessments/hooks/useAssessments.js";

import {
  createAssessmentSchema,
  updateAssessmentSchema,
  ASSESSMENT_STATUSES
} from "@/features/assessments/schemas/assessment.schema.js";

const ACTIVE_ENROLLMENT_STATUSES = new Set([
  "enrolled",
  "in_progress",
  "completed"
]);

/**
 * Creates a stable client-side identifier for an assessment question or
 * option. These identifiers are stored by the backend and used to associate
 * answers with the immutable assessment version.
 */
function createClientId() {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
}

function createEmptyOption() {
  return {
    optionId: createClientId(),
    text: ""
  };
}

function createEmptyQuestion() {
  const options = [createEmptyOption(), createEmptyOption()];

  return {
    questionId: createClientId(),
    questionText: "",
    options,
    correctOptionId: "",
    marks: 1,
    explanation: ""
  };
}

function createEmptyForm() {
  return {
    title: "",
    description: "",
    kind: "course",
    subject: "",
    opensAt: null,
    closesAt: null,
    passingPercentage: 40,
    durationMinutes: 30,
    maxAttempts: 1,
    questions: [createEmptyQuestion()]
  };
}

function getAssessmentStatusTone(status) {
  if (status === "published") return "success";
  if (status === "archived") return "warning";
  return "neutral";
}

/** Makes assessment lifecycle badges readable without relying on color alone. */
function AssessmentStatusBadge({ status }) {
  const presentation = {
    draft: { Icon: FileEdit },
    published: { Icon: CheckCircle2 },
    archived: { Icon: Archive }
  }[status] ?? { Icon: CircleAlert };
  const { Icon } = presentation;

  return (
    <Badge
      tone={getAssessmentStatusTone(status)}
      className="inline-flex items-center gap-1.5 whitespace-nowrap capitalize"
    >
      <Icon size={13} aria-hidden="true" />
      {status}
    </Badge>
  );
}

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium"
  }).format(date);
}

function getErrorMessage(error) {
  return (
    error?.response?.data?.message ??
    error?.message ??
    "Something went wrong. Please try again."
  );
}

const fieldClassName =
  "min-h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60";

const labelClassName = "mb-1.5 block text-sm font-medium text-foreground";

const helperClassName = "mt-1 text-xs text-muted-foreground";

/**
 * Course assessment management workspace.
 *
 * The backend remains authoritative for role permissions, assessment
 * lifecycle transitions, version consistency and answer-key protection.
 */
export function AssessmentsPage() {
  const organizationId = useOrganizationStore(
    (state) => state.selectedOrganizationId
  );
  return <AssessmentWorkspace key={organizationId} />;
}
function AssessmentWorkspace() {
  const [courseParams] = useSearchParams();
  const organizationId = useOrganizationStore(
    (state) => state.selectedOrganizationId
  );

  const { role, isPending: membershipLoading } =
    useCurrentOrganizationMembership();

  const isTrainee = role === "trainee";
  const canManage = role === "admin" || role === "trainer";

  const [courseSelection, setCourseSelection] = useState({
    organizationId: null,
    courseId: ""
  });
  const [status, setStatus] = useState("");
  const [pageSelection, setPageSelection] = useState({
    organizationId: null,
    courseId: "",
    page: 1
  });
  const [assessmentSelection, setAssessmentSelection] = useState({
    organizationId: null,
    courseId: "",
    assessmentId: ""
  });
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [assessmentLayout, setAssessmentLayout] = useCollectionViewMode(
    "assessments",
    "list"
  );
  const [view, setView] = useState(
    courseParams.get("view") === "questionnaires"
      ? "questionnaires"
      : "assessments"
  );
  const [dirty, setDirty] = useState(false),
    [bankDirty, setBankDirty] = useState(false),
    [preview, setPreview] = useState(false),
    [editorRevision, setEditorRevision] = useState(0),
    [hydratedId, setHydratedId] = useState("");
  const [form, setForm] = useState(createEmptyForm);
  const [formError, setFormError] = useState("");
  const [editorMode, setEditorMode] = useState("create");

  const coursesQuery = useCourses({
    organizationId,
    page: 1,
    limit: 100,
    sortBy: "createdAt",
    sortOrder: "desc",
    enabled: canManage
  });

  const enrollmentsQuery = useMyCourseEnrollments({
    organizationId,
    enabled: isTrainee
  });

  const courseOptions = useMemo(() => {
    if (isTrainee) {
      return (enrollmentsQuery.data?.items ?? [])
        .filter((enrollment) =>
          ACTIVE_ENROLLMENT_STATUSES.has(enrollment.status)
        )
        .map((enrollment) => {
          const course = enrollment.course;

          return {
            id:
              typeof course === "string"
                ? course
                : (course?.id ?? course?._id ?? enrollment.courseId),
            title:
              typeof course === "object"
                ? (course?.title ?? "Enrolled course")
                : (enrollment.courseTitle ?? "Enrolled course")
          };
        })
        .filter((course) => Boolean(course.id));
    }

    return (coursesQuery.data?.items ?? []).map((course) => ({
      id: course.id ?? course._id,
      title: course.title
    }));
  }, [isTrainee, enrollmentsQuery.data, coursesQuery.data]);

  const savedCourseId =
    courseSelection.organizationId === organizationId
      ? courseSelection.courseId
      : (courseParams.get("courseId") ?? "");
  const courseId = courseOptions.some((course) => course.id === savedCourseId)
    ? savedCourseId
    : (courseOptions[0]?.id ?? "");
  const page =
    pageSelection.organizationId === organizationId &&
    pageSelection.courseId === courseId
      ? pageSelection.page
      : 1;
  const selectedAssessmentId =
    assessmentSelection.organizationId === organizationId &&
    assessmentSelection.courseId === courseId
      ? assessmentSelection.assessmentId
      : "";

  function setCourseId(nextCourseId) {
    setCourseSelection({ organizationId, courseId: nextCourseId });
  }

  function setPage(nextPage) {
    setPageSelection((current) => {
      const currentPage =
        current.organizationId === organizationId &&
        current.courseId === courseId
          ? current.page
          : 1;

      return {
        organizationId,
        courseId,
        page: typeof nextPage === "function" ? nextPage(currentPage) : nextPage
      };
    });
  }

  function setSelectedAssessmentId(assessmentId) {
    setAssessmentSelection({
      organizationId,
      courseId,
      assessmentId
    });
  }

  const selectedCourseExists = courseOptions.some(
    (course) => course.id === courseId
  );

  const assessmentsQuery = useAssessments({
    organizationId,
    courseId: selectedCourseExists ? courseId : "",
    page,
    limit: 20,
    status: status || undefined,
    sortBy: "createdAt",
    sortOrder: "desc",
    enabled: selectedCourseExists && view === "assessments"
  });

  const selectedAssessmentQuery = useAssessment({
    organizationId,
    assessmentId: selectedAssessmentId,
    enabled: Boolean(selectedAssessmentId)
  });

  const createMutation = useCreateAssessment();
  const updateMutation = useUpdateAssessment();
  const publishMutation = usePublishAssessment();
  const versionMutation = useCreateAssessmentVersion();
  const archiveMutation = useArchiveAssessment();

  const isMutating =
    createMutation.isPending ||
    updateMutation.isPending ||
    publishMutation.isPending ||
    versionMutation.isPending ||
    archiveMutation.isPending;

  const assessments = assessmentsQuery.data?.items ?? [];
  const pagination = assessmentsQuery.data?.pagination;

  /**
   * Loads a draft into the editor. Correct answers are available to
   * authorized management roles through the backend assessment response.
   */
  useEffect(() => {
    if (
      editorMode !== "edit" ||
      !selectedAssessmentQuery.data ||
      hydratedId === selectedAssessmentId
    ) {
      return;
    }

    const assessment = selectedAssessmentQuery.data;
    // Hydrate once per selected draft; background refetches must retain local edits.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHydratedId(selectedAssessmentId);
    setEditorRevision(assessment.__v ?? 0);

    setForm({
      title: assessment.title ?? "",
      description: assessment.description ?? "",
      kind: assessment.kind ?? "course",
      subject: assessment.subject ?? "",
      opensAt: assessment.opensAt ?? null,
      closesAt: assessment.closesAt ?? null,
      passingPercentage: assessment.passingPercentage ?? 40,
      durationMinutes: assessment.durationMinutes ?? 30,
      maxAttempts: assessment.maxAttempts ?? 1,
      questions: (assessment.questions ?? []).map((question) => ({
        questionId: question.questionId,
        questionText: question.questionText,
        options: (question.options ?? []).map((option) => ({
          optionId: option.optionId,
          text: option.text
        })),
        correctOptionId: question.correctOptionId,
        marks: question.marks ?? 1,
        explanation: question.explanation ?? ""
      }))
    });
  }, [
    editorMode,
    selectedAssessmentQuery.data,
    hydratedId,
    selectedAssessmentId
  ]);

  function openCreateEditor() {
    setDirty(false);
    setBankDirty(false);
    setPreview(false);
    setHydratedId("");
    setSelectedAssessmentId("");
    setEditorMode("create");
    setForm(createEmptyForm());
    setFormError("");
    setIsEditorOpen(true);
  }

  function openEditEditor(assessment) {
    setDirty(false);
    setBankDirty(false);
    setPreview(false);
    setHydratedId("");
    setSelectedAssessmentId(assessment.id);
    setEditorMode("edit");
    setFormError("");
    setIsEditorOpen(true);
  }

  async function closeEditor(saved = false) {
    if (
      saved !== true &&
      (dirty || bankDirty) &&
      !(await confirmAction(
        "Your assessment and question-bank edits have not been saved.",
        {
          title: "Discard your changes?",
          confirmLabel: "Discard changes",
          destructive: true
        }
      ))
    )
      return;
    setDirty(false);
    setBankDirty(false);
    setPreview(false);
    setIsEditorOpen(false);
    setSelectedAssessmentId("");
    setFormError("");
  }

  function updateFormField(field, value) {
    setDirty(true);
    setForm((current) => ({
      ...current,
      [field]: value
    }));
  }

  function updateQuestion(questionId, updates) {
    setDirty(true);
    setForm((current) => ({
      ...current,
      questions: current.questions.map((question) =>
        question.questionId === questionId
          ? { ...question, ...updates }
          : question
      )
    }));
  }

  function addQuestion() {
    setDirty(true);
    setForm((current) => ({
      ...current,
      questions: [...current.questions, createEmptyQuestion()]
    }));
  }

  async function removeQuestion(questionId) {
    if (
      !(await confirmAction(
        "This question will be removed from the assessment draft.",
        {
          title: "Remove this question?",
          confirmLabel: "Remove question",
          destructive: true
        }
      ))
    )
      return;
    setDirty(true);
    setForm((current) => {
      if (current.questions.length <= 1) return current;

      return {
        ...current,
        questions: current.questions.filter(
          (question) => question.questionId !== questionId
        )
      };
    });
  }

  function addOption(questionId) {
    setDirty(true);
    setForm((current) => ({
      ...current,
      questions: current.questions.map((question) => {
        if (question.questionId !== questionId) return question;

        return {
          ...question,
          options: [...question.options, createEmptyOption()]
        };
      })
    }));
  }

  function updateOption(questionId, optionId, text) {
    setDirty(true);
    setForm((current) => ({
      ...current,
      questions: current.questions.map((question) => {
        if (question.questionId !== questionId) return question;

        return {
          ...question,
          options: question.options.map((option) =>
            option.optionId === optionId ? { ...option, text } : option
          )
        };
      })
    }));
  }

  function removeOption(questionId, optionId) {
    setDirty(true);
    setForm((current) => ({
      ...current,
      questions: current.questions.map((question) => {
        if (question.questionId !== questionId) return question;
        if (question.options.length <= 2) return question;

        const options = question.options.filter(
          (option) => option.optionId !== optionId
        );

        return {
          ...question,
          options,
          correctOptionId:
            question.correctOptionId === optionId
              ? ""
              : question.correctOptionId
        };
      })
    }));
  }

  function updateQuestionMarks(questionId, value) {
    updateQuestion(questionId, {
      marks: value === "" ? "" : Number(value)
    });
  }

  async function handleSaveAssessment(event) {
    event.preventDefault();
    setFormError("");
    if (bankDirty) {
      setFormError(
        "Save or cancel the reusable question edits before saving this assessment."
      );
      return;
    }

    const schema =
      editorMode === "create" ? createAssessmentSchema : updateAssessmentSchema;

    const validation = schema.safeParse(editorMode === "create" ? form : form);

    if (!validation.success) {
      setFormError(
        validation.error.issues[0]?.message ??
          "Please check the assessment details."
      );
      return;
    }

    try {
      if (editorMode === "create") {
        await createMutation.mutateAsync({
          organizationId,
          courseId,
          payload: validation.data
        });
      } else {
        await updateMutation.mutateAsync({
          organizationId,
          assessmentId: selectedAssessmentId,
          payload: { ...validation.data, expectedRevision: editorRevision }
        });
      }

      closeEditor(true);
    } catch (error) {
      setFormError(getErrorMessage(error));
    }
  }

  async function reloadAssessmentDraft() {
    if (
      dirty &&
      !(await confirmAction(
        "Discard assessment edits and reload the latest saved draft?",
        {
          title: "Reload saved draft?",
          confirmLabel: "Reload draft",
          destructive: true
        }
      ))
    )
      return;
    const result = await selectedAssessmentQuery.refetch();
    if (result.error) {
      setFormError(result.error.message);
      return;
    }
    setDirty(false);
    setHydratedId("");
    setFormError("");
  }

  async function handlePublish(assessmentId) {
    const confirmed = await confirmAction(
      "Trainees will be able to access the published version.",
      { title: "Publish this assessment?", confirmLabel: "Publish assessment" }
    );

    if (!confirmed) return;

    try {
      await publishMutation.mutateAsync({
        organizationId,
        assessmentId
      });
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  async function handleCreateVersion(assessmentId) {
    const confirmed = await confirmAction(
      "The currently published version will remain available until the new draft is published.",
      { title: "Create a new draft version?", confirmLabel: "Create draft" }
    );

    if (!confirmed) return;

    try {
      const result = await versionMutation.mutateAsync({
        organizationId,
        assessmentId
      });

      setSelectedAssessmentId(result.id);
      setEditorMode("edit");
      setIsEditorOpen(true);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  async function handleArchive(assessmentId) {
    const confirmed = await confirmAction(
      "Existing attempt history will be retained. The assessment will no longer be available for new attempts.",
      {
        title: "Archive this assessment?",
        confirmLabel: "Archive assessment",
        destructive: true
      }
    );

    if (!confirmed) return;

    try {
      await archiveMutation.mutateAsync({
        organizationId,
        assessmentId
      });
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  const coursesLoading =
    membershipLoading ||
    (isTrainee ? enrollmentsQuery.isLoading : coursesQuery.isLoading);

  const coursesError = isTrainee ? enrollmentsQuery.error : coursesQuery.error;

  if (!membershipLoading && !organizationId) {
    return (
      <div className="page-tone-sand mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
        <PageHeader
          eyebrow="Learning"
          title="Assessments"
          description="Select an organisation to access course assessments."
        />
        <Card>
          <p className="text-muted-foreground text-sm">
            No organisation is currently selected.
          </p>
        </Card>
      </div>
    );
  }

  if (!membershipLoading && !canManage && !isTrainee) {
    return (
      <div className="page-tone-sand mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
        <PageHeader
          eyebrow="Learning"
          title="Assessments"
          description="Assessment access is available to organisation administrators, trainers and trainees."
        />
        <Card>
          <p className="text-muted-foreground text-sm">
            Your current organisation role does not have access to assessments.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="page-tone-sand mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Learning"
        title="Assessments"
        description={
          isTrainee
            ? "View published assessments available in your enrolled courses."
            : "Create, manage and publish versioned course assessments."
        }
        actions={
          canManage && selectedCourseExists && view === "assessments" ? (
            <Button onClick={openCreateEditor}>
              <Plus size={16} aria-hidden="true" />
              Create assessment
            </Button>
          ) : null
        }
      />

      <nav aria-label="Assessment areas" className="flex flex-wrap gap-2">
        {[
          ["assessments", "MCQ assessments"],
          ["questionnaires", "Trainer questionnaires"]
        ].map(([value, label]) => (
          <Button
            key={value}
            variant={view === value ? "secondary" : "outline"}
            aria-pressed={view === value}
            onClick={async () => {
              if (
                useDraftNavigationStore.getState().dirty &&
                !(await confirmAction(
                  "Discard unsaved changes before switching assessment areas?",
                  {
                    title: "Switch assessment area?",
                    confirmLabel: "Discard and switch",
                    destructive: true
                  }
                ))
              )
                return;
              setIsEditorOpen(false);
              setDirty(false);
              setBankDirty(false);
              setView(value);
            }}
          >
            {value === "assessments" ? (
              <ClipboardCheck size={16} aria-hidden="true" />
            ) : (
              <ClipboardList size={16} aria-hidden="true" />
            )}
            {label}
          </Button>
        ))}
      </nav>

      <Card className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClassName} htmlFor="assessment-course">
              Course
            </label>
            <select
              id="assessment-course"
              className={fieldClassName}
              value={courseId}
              onChange={async (event) => {
                if (
                  useDraftNavigationStore.getState().dirty &&
                  !(await confirmAction(
                    "Discard unsaved changes before switching courses?",
                    {
                      title: "Switch course?",
                      confirmLabel: "Discard and switch",
                      destructive: true
                    }
                  ))
                )
                  return;
                setIsEditorOpen(false);
                setDirty(false);
                setBankDirty(false);
                setCourseId(event.target.value);
                setPage(1);
                setSelectedAssessmentId("");
              }}
              disabled={coursesLoading || courseOptions.length === 0}
            >
              <option value="">Select a course</option>
              {courseOptions.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.title}
                </option>
              ))}
            </select>
          </div>

          {canManage && view === "assessments" && (
            <div>
              <label className={labelClassName} htmlFor="assessment-status">
                Status
              </label>
              <select
                id="assessment-status"
                className={fieldClassName}
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value);
                  setPage(1);
                }}
              >
                <option value="">All statuses</option>
                {ASSESSMENT_STATUSES.map((item) => (
                  <option key={item} value={item}>
                    {item.charAt(0).toUpperCase() + item.slice(1)}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </Card>

      {coursesLoading && (
        <Card>
          <SectionSkeleton
            label="Loading courses"
            variant="assessmentCourseRows"
          />
        </Card>
      )}

      {coursesError && (
        <Card>
          <p className="text-destructive text-sm">
            {getErrorMessage(coursesError)}
          </p>
        </Card>
      )}

      {!coursesLoading && courseOptions.length === 0 && (
        <Card>
          <p className="text-muted-foreground text-sm">
            {isTrainee
              ? "You need an active course enrollment to access assessments. Withdrawn and cancelled enrollments are not eligible."
              : "No courses are available in this organisation."}
          </p>
        </Card>
      )}

      {selectedCourseExists && view === "questionnaires" && (
        <QuestionnairesPanel
          organizationId={organizationId}
          courseId={courseId}
          role={role}
        />
      )}
      {selectedCourseExists && view === "assessments" && (
        <>
          <DataToolbar
            resultCount={assessments.length}
            totalCount={assessmentsQuery.data?.pagination?.total}
            resultLabel="assessments"
            isBusy={assessmentsQuery.isFetching}
            view={assessmentLayout}
            onViewChange={setAssessmentLayout}
            viewLabel="Assessment layout"
            actions={
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => assessmentsQuery.refetch()}
                disabled={assessmentsQuery.isFetching}
              >
                {assessmentsQuery.isFetching ? "Refreshing…" : "Refresh"}
              </Button>
            }
          />

          {assessmentsQuery.isLoading &&
            (assessmentLayout === "list" ? (
              <TableSkeleton label="Loading assessments" rows={5} columns={5} />
            ) : (
              <SectionSkeleton
                label="Loading assessments"
                variant="assessmentCards"
              />
            ))}

          {assessmentsQuery.error && (
            <Card className="border-destructive/30 bg-destructive/[0.025]">
              <p className="text-destructive text-sm">
                {getErrorMessage(assessmentsQuery.error)}
              </p>
              <Button
                className="mt-3"
                variant="outline"
                size="sm"
                onClick={() => assessmentsQuery.refetch()}
              >
                Retry
              </Button>
            </Card>
          )}

          {!assessmentsQuery.isLoading &&
            !assessmentsQuery.error &&
            assessments.length === 0 && (
              <Card className="py-10 text-center">
                <h2 className="text-foreground font-semibold">
                  No assessments found
                </h2>
                <p className="text-muted-foreground mt-2 text-sm">
                  {canManage
                    ? "Create an assessment to add learning evaluations to this course."
                    : "There are no published assessments available for this course."}
                </p>
                {canManage && (
                  <Button className="mt-4" onClick={openCreateEditor}>
                    Create assessment
                  </Button>
                )}
              </Card>
            )}

          {!assessmentsQuery.isLoading &&
            !assessmentsQuery.error &&
            assessments.length > 0 &&
            (assessmentLayout === "list" ? (
              <DataTable
                caption="Course assessments"
                minWidth="84rem"
                rows={assessments}
                getRowKey={(assessment) => assessment.id}
                columns={[
                  {
                    key: "title",
                    label: "Assessment",
                    rowHeader: true,
                    cellClassName: "min-w-60",
                    render: (assessment) => (
                      <div className="max-w-sm min-w-0 space-y-1">
                        <p className="font-semibold">{assessment.title}</p>
                        <p className="text-muted-foreground line-clamp-2 text-xs font-normal">
                          {assessment.description || "No description provided."}
                        </p>
                      </div>
                    )
                  },
                  {
                    key: "status",
                    label: "Status",
                    width: "14rem",
                    render: (assessment) => (
                      <div className="inline-flex w-max min-w-max flex-nowrap items-center gap-2 whitespace-nowrap">
                        <AssessmentStatusBadge status={assessment.status} />
                        {assessment.version != null ? (
                          <span className="text-muted-foreground shrink-0 text-xs font-medium whitespace-nowrap tabular-nums">
                            Version {assessment.version}
                          </span>
                        ) : null}
                      </div>
                    )
                  },
                  {
                    key: "subject",
                    label: "Subject",
                    render: (assessment) => assessment.subject || "General"
                  },
                  {
                    key: "questions",
                    label: "Questions",
                    numeric: true,
                    render: (assessment) => assessment.questions?.length ?? 0
                  },
                  {
                    key: "scoring",
                    label: "Scoring & attempts",
                    cellClassName: "min-w-48",
                    render: (assessment) => (
                      <div className="space-y-1 text-xs">
                        <p>{assessment.totalMarks ?? 0} marks</p>
                        <p className="text-muted-foreground">
                          Pass {assessment.passingPercentage ?? 40}% ·{" "}
                          {assessment.maxAttempts ?? "Unlimited"} attempts
                        </p>
                      </div>
                    )
                  },
                  {
                    key: "schedule",
                    label: "Schedule",
                    cellClassName: "min-w-36",
                    render: (assessment) => (
                      <div className="space-y-1 text-xs">
                        <p>{assessment.durationMinutes ?? "—"} min</p>
                        <p className="text-muted-foreground">
                          Due {formatDate(assessment.closesAt)}
                        </p>
                      </div>
                    )
                  },
                  {
                    key: "updatedAt",
                    label: "Updated",
                    render: (assessment) => formatDate(assessment.updatedAt)
                  },
                  {
                    key: "actions",
                    label: "Actions",
                    width: "14rem",
                    actionMenu: false,
                    render: (assessment) =>
                      canManage ? (
                        <TableActionsMenu
                          label={`Actions for ${assessment.title}`}
                          actions={
                            assessment.status === "draft"
                              ? [
                                  {
                                    label: "Edit assessment",
                                    onSelect: () => openEditEditor(assessment)
                                  },
                                  {
                                    label: "Publish assessment",
                                    onSelect: () =>
                                      handlePublish(assessment.id),
                                    disabled: isMutating
                                  }
                                ]
                              : assessment.status === "published"
                                ? [
                                    {
                                      label: "Create new version",
                                      onSelect: () =>
                                        handleCreateVersion(assessment.id),
                                      disabled: isMutating
                                    },
                                    {
                                      label: "Archive assessment",
                                      onSelect: () =>
                                        handleArchive(assessment.id),
                                      disabled: isMutating,
                                      danger: true
                                    }
                                  ]
                                : []
                          }
                        />
                      ) : assessment.status === "published" ? (
                        <TableActionsMenu
                          label={`Actions for ${assessment.title}`}
                          primary={
                            <Button asChild size="sm">
                              <Link
                                to={`/workspace/assessments/${assessment.id}/take`}
                              >
                                Open assessment
                              </Link>
                            </Button>
                          }
                        />
                      ) : (
                        <span className="text-muted-foreground text-xs">
                          Not available
                        </span>
                      )
                  }
                ]}
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {assessments.map((assessment) => (
                  <Card key={assessment.id} className="space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h2 className="text-foreground font-semibold">
                          {assessment.title}
                        </h2>

                        <div className="mt-2 inline-flex w-max max-w-full flex-nowrap items-center gap-2 whitespace-nowrap">
                          <AssessmentStatusBadge status={assessment.status} />
                          {assessment.version != null && (
                            <Badge tone="neutral" className="shrink-0">
                              Version {assessment.version}
                            </Badge>
                          )}
                        </div>

                        {assessment.description && (
                          <p className="text-muted-foreground mt-2 text-sm">
                            {assessment.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="text-muted-foreground flex flex-wrap gap-x-5 gap-y-2 text-xs">
                      {assessment.subject && (
                        <span>Subject: {assessment.subject}</span>
                      )}
                      {assessment.closesAt && (
                        <span>Deadline: {formatDate(assessment.closesAt)}</span>
                      )}
                      <span>{assessment.questions?.length ?? 0} questions</span>
                      <span>{assessment.totalMarks ?? 0} total marks</span>
                      <span>Pass: {assessment.passingPercentage ?? 40}%</span>
                      <span>
                        Duration: {assessment.durationMinutes ?? "—"} min
                      </span>
                      <span>
                        Maximum attempts: {assessment.maxAttempts ?? "—"}
                      </span>
                      <span>Updated: {formatDate(assessment.updatedAt)}</span>
                    </div>

                    {!canManage && assessment.status === "published" && (
                      <Button asChild size="sm">
                        <Link
                          to={`/workspace/assessments/${assessment.id}/take`}
                        >
                          Open assessment
                        </Link>
                      </Button>
                    )}
                    {canManage && (
                      <div className="border-border flex flex-wrap gap-2 border-t pt-3">
                        {assessment.status === "draft" && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openEditEditor(assessment)}
                            >
                              Edit draft
                            </Button>
                            <Button
                              size="sm"
                              onClick={() => handlePublish(assessment.id)}
                              disabled={isMutating}
                            >
                              Publish
                            </Button>
                          </>
                        )}

                        {assessment.status === "published" && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleCreateVersion(assessment.id)}
                              disabled={isMutating}
                            >
                              Create new version
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => handleArchive(assessment.id)}
                              disabled={isMutating}
                            >
                              Archive
                            </Button>
                          </>
                        )}
                      </div>
                    )}
                  </Card>
                ))}
              </div>
            ))}

          {pagination && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-muted-foreground text-sm">
                Page {pagination.page ?? page}
                {pagination.totalPages ? ` of ${pagination.totalPages}` : ""}
              </p>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1 || assessmentsQuery.isFetching}
                  onClick={() => setPage((current) => current - 1)}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={
                    assessmentsQuery.isFetching ||
                    (pagination.totalPages != null &&
                      page >= pagination.totalPages) ||
                    assessments.length < 20
                  }
                  onClick={() => setPage((current) => current + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      {isEditorOpen && canManage && (
        <ResponsivePanel
          open
          onOpenChange={(value) => {
            if (!value && !isMutating) closeEditor();
          }}
          title={
            editorMode === "create"
              ? "Create assessment"
              : "Edit draft assessment"
          }
          description="Build a versioned assessment, preview its questions and manage reusable content."
          busy={isMutating}
          size="xl"
        >
          <Button
            variant="outline"
            className="mb-4"
            onClick={() => setPreview(!preview)}
          >
            {preview ? "Return to assessment editor" : "Preview assessment"}
          </Button>
          {preview && (
            <section
              aria-label="Assessment draft preview"
              className="space-y-4"
            >
              <p className="text-muted-foreground text-sm">
                Unpublished preview. No learner attempt is started.
              </p>
              <h2 className="text-xl font-semibold">
                {form.title || "Untitled assessment"}
              </h2>
              <p className="whitespace-pre-wrap">{form.description}</p>
              {form.questions.map((q, i) => (
                <Card key={q.questionId}>
                  <h3 className="font-medium">
                    {i + 1}. {q.questionText || "Untitled question"}
                  </h3>
                  <ul className="mt-3 list-disc space-y-2 pl-5">
                    {q.options.map((o) => (
                      <li key={o.optionId}>{o.text || "Empty option"}</li>
                    ))}
                  </ul>
                </Card>
              ))}
            </section>
          )}
          <div hidden={preview} inert={isMutating}>
            <QuestionBankPanel
              key={`${organizationId}:${courseId}`}
              onDirtyChange={setBankDirty}
              organizationId={organizationId}
              courseId={courseId}
              subject={form.subject}
              questions={form.questions}
              onAdd={(question) => {
                setDirty(true);
                setForm((current) => ({
                  ...current,
                  questions: [...current.questions, question]
                }));
              }}
            />
            <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2
                  id="assessment-editor-title"
                  className="text-lg font-semibold"
                >
                  {editorMode === "create"
                    ? "Create assessment"
                    : "Edit draft assessment"}
                </h2>
                <p className="text-muted-foreground mt-1 text-sm">
                  Configure multiple-choice questions and assessment rules.
                </p>
              </div>
              <Button
                size="sm"
                variant="ghost"
                onClick={closeEditor}
                disabled={isMutating}
              >
                Close
              </Button>
            </div>

            {editorMode === "edit" && selectedAssessmentQuery.isLoading && (
              <SectionSkeleton
                label="Loading assessment details"
                variant="assessmentDetails"
                className="py-4"
              />
            )}

            {editorMode === "edit" && selectedAssessmentQuery.error && (
              <p className="text-destructive py-4 text-sm">
                {getErrorMessage(selectedAssessmentQuery.error)}
              </p>
            )}
            {editorMode === "edit" && (
              <Button
                variant="outline"
                onClick={reloadAssessmentDraft}
                disabled={isMutating || selectedAssessmentQuery.isFetching}
              >
                Reload assessment draft
              </Button>
            )}

            {(editorMode === "create" || selectedAssessmentQuery.data) && (
              <form className="space-y-6" onSubmit={handleSaveAssessment}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label
                      className={labelClassName}
                      htmlFor="assessment-title"
                    >
                      Title
                    </label>
                    <input
                      id="assessment-title"
                      className={fieldClassName}
                      value={form.title}
                      onChange={(event) =>
                        updateFormField("title", event.target.value)
                      }
                      minLength={3}
                      maxLength={200}
                      required
                    />
                  </div>

                  <div>
                    <label className={labelClassName} htmlFor="assessment-kind">
                      Assessment type
                    </label>
                    <select
                      id="assessment-kind"
                      className={fieldClassName}
                      value={form.kind ?? "course"}
                      onChange={(event) =>
                        updateFormField("kind", event.target.value)
                      }
                    >
                      {[
                        "course",
                        "subject",
                        "module",
                        "lesson",
                        "final",
                        ...(form.kind === "questionnaire"
                          ? ["questionnaire"]
                          : [])
                      ].map((kind) => (
                        <option key={kind} value={kind}>
                          {kind === "questionnaire"
                            ? "Legacy graded questionnaire"
                            : kind}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      className={labelClassName}
                      htmlFor="assessment-subject"
                    >
                      Subject / topic
                    </label>
                    <input
                      id="assessment-subject"
                      className={fieldClassName}
                      maxLength={200}
                      value={form.subject ?? ""}
                      onChange={(event) =>
                        updateFormField("subject", event.target.value)
                      }
                    />
                  </div>
                  {["opensAt", "closesAt"].map((name) => (
                    <div key={name}>
                      <label
                        className={labelClassName}
                        htmlFor={`assessment-${name}`}
                      >
                        {name === "opensAt"
                          ? "Available from"
                          : "Submission deadline"}{" "}
                        (your timezone)
                      </label>
                      <input
                        id={`assessment-${name}`}
                        type="datetime-local"
                        className={fieldClassName}
                        value={
                          form[name]
                            ? new Date(
                                new Date(form[name]).getTime() -
                                  new Date(form[name]).getTimezoneOffset() *
                                    60000
                              )
                                .toISOString()
                                .slice(0, 16)
                            : ""
                        }
                        onChange={(event) =>
                          updateFormField(
                            name,
                            event.target.value
                              ? new Date(event.target.value).toISOString()
                              : null
                          )
                        }
                      />
                    </div>
                  ))}
                  <div className="sm:col-span-2">
                    <label
                      className={labelClassName}
                      htmlFor="assessment-description"
                    >
                      Description
                    </label>
                    <textarea
                      id="assessment-description"
                      className={`${fieldClassName} min-h-24`}
                      value={form.description}
                      onChange={(event) =>
                        updateFormField("description", event.target.value)
                      }
                      maxLength={2000}
                      rows={3}
                    />
                  </div>

                  <div>
                    <label
                      className={labelClassName}
                      htmlFor="assessment-duration"
                    >
                      Duration (minutes)
                    </label>
                    <input
                      id="assessment-duration"
                      className={fieldClassName}
                      type="number"
                      min="1"
                      max="600"
                      value={form.durationMinutes}
                      onChange={(event) =>
                        updateFormField(
                          "durationMinutes",
                          event.target.value === ""
                            ? ""
                            : Number(event.target.value)
                        )
                      }
                      required
                    />
                  </div>

                  <div>
                    <label
                      className={labelClassName}
                      htmlFor="assessment-attempts"
                    >
                      Maximum attempts
                    </label>
                    <input
                      id="assessment-attempts"
                      className={fieldClassName}
                      type="number"
                      min="1"
                      max="100"
                      value={form.maxAttempts}
                      onChange={(event) =>
                        updateFormField(
                          "maxAttempts",
                          event.target.value === ""
                            ? ""
                            : Number(event.target.value)
                        )
                      }
                      required
                    />
                  </div>

                  <div>
                    <label
                      className={labelClassName}
                      htmlFor="assessment-passing"
                    >
                      Passing percentage
                    </label>
                    <input
                      id="assessment-passing"
                      className={fieldClassName}
                      type="number"
                      min="0"
                      max="100"
                      value={form.passingPercentage}
                      onChange={(event) =>
                        updateFormField(
                          "passingPercentage",
                          event.target.value === ""
                            ? ""
                            : Number(event.target.value)
                        )
                      }
                      required
                    />
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-semibold">Questions</h3>
                      <p className={helperClassName}>
                        Add between 1 and 200 multiple-choice questions.
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={addQuestion}
                      disabled={form.questions.length >= 200}
                    >
                      Add question
                    </Button>
                  </div>

                  {form.questions.map((question, questionIndex) => (
                    <section
                      key={question.questionId}
                      className="border-border space-y-4 rounded-lg border p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-medium">
                          Question {questionIndex + 1}
                        </h4>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => removeQuestion(question.questionId)}
                          disabled={form.questions.length <= 1}
                        >
                          Remove
                        </Button>
                      </div>

                      <div>
                        <label
                          className={labelClassName}
                          htmlFor={`question-${question.questionId}`}
                        >
                          Question text
                        </label>
                        <textarea
                          id={`question-${question.questionId}`}
                          className={`${fieldClassName} min-h-20`}
                          value={question.questionText}
                          onChange={(event) =>
                            updateQuestion(question.questionId, {
                              questionText: event.target.value
                            })
                          }
                          maxLength={3000}
                          required
                          rows={2}
                        />
                      </div>

                      <fieldset
                        className="space-y-3"
                        aria-label={`Correct answer for question ${questionIndex + 1}`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <legend className="text-sm font-medium">
                            Options and correct answer
                          </legend>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => addOption(question.questionId)}
                            disabled={question.options.length >= 10}
                          >
                            Add option
                          </Button>
                        </div>

                        {question.options.map((option, optionIndex) => (
                          <div
                            key={option.optionId}
                            className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2"
                          >
                            <input
                              type="radio"
                              name={`correct-${question.questionId}`}
                              aria-label={`Mark option ${optionIndex + 1} as correct`}
                              checked={
                                question.correctOptionId === option.optionId
                              }
                              onChange={() =>
                                updateQuestion(question.questionId, {
                                  correctOptionId: option.optionId
                                })
                              }
                              className="accent-primary size-4"
                            />

                            <input
                              className={fieldClassName}
                              value={option.text}
                              onChange={(event) =>
                                updateOption(
                                  question.questionId,
                                  option.optionId,
                                  event.target.value
                                )
                              }
                              placeholder={`Option ${optionIndex + 1}`}
                              maxLength={1000}
                              aria-label={`Question ${questionIndex + 1}, option ${optionIndex + 1}`}
                              required
                            />

                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                removeOption(
                                  question.questionId,
                                  option.optionId
                                )
                              }
                              disabled={question.options.length <= 2}
                              aria-label={`Remove option ${optionIndex + 1}`}
                            >
                              Remove
                            </Button>
                          </div>
                        ))}

                        <p
                          className={
                            question.correctOptionId
                              ? "text-success text-xs"
                              : "text-destructive text-xs"
                          }
                          role={question.correctOptionId ? "status" : "alert"}
                        >
                          {question.correctOptionId
                            ? "Correct answer selected."
                            : "Select the radio button beside the correct answer."}
                        </p>
                      </fieldset>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <label
                            className={labelClassName}
                            htmlFor={`marks-${question.questionId}`}
                          >
                            Marks
                          </label>
                          <input
                            id={`marks-${question.questionId}`}
                            className={fieldClassName}
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={question.marks}
                            onChange={(event) =>
                              updateQuestionMarks(
                                question.questionId,
                                event.target.value
                              )
                            }
                            required
                          />
                        </div>

                        <div>
                          <label
                            className={labelClassName}
                            htmlFor={`explanation-${question.questionId}`}
                          >
                            Explanation (optional)
                          </label>
                          <input
                            id={`explanation-${question.questionId}`}
                            className={fieldClassName}
                            value={question.explanation}
                            onChange={(event) =>
                              updateQuestion(question.questionId, {
                                explanation: event.target.value
                              })
                            }
                            maxLength={2000}
                          />
                        </div>
                      </div>
                    </section>
                  ))}
                </div>

                {formError && (
                  <p
                    role="alert"
                    className="border-destructive/30 bg-destructive/10 text-destructive rounded-md border p-3 text-sm"
                  >
                    {formError}
                  </p>
                )}

                <div className="border-border flex flex-wrap justify-end gap-2 border-t pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={closeEditor}
                    disabled={isMutating}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={isMutating}>
                    {isMutating
                      ? "Saving…"
                      : editorMode === "create"
                        ? "Create draft"
                        : "Save changes"}
                  </Button>
                </div>
              </form>
            )}
          </div>
          <UnsavedChangesGuard dirty={dirty || bankDirty} />
        </ResponsivePanel>
      )}
    </div>
  );
}
