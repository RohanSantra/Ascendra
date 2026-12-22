import { MemberIdentity } from "@/components/shared/MemberIdentity.jsx";
import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/Card.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";
import { Pagination } from "@/components/shared/Pagination.jsx";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog.jsx";
import { UnsavedChangesGuard } from "@/components/shared/UnsavedChangesGuard.jsx";
import { confirmAction } from "@/lib/ui/confirmationQueue.js";
import { useEnrollments } from "@/features/enrollments/hooks/useEnrollments.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { useDraftNavigationStore } from "@/stores/draftNavigation.store.js";
import {
  getQuestionnaires,
  getQuestionnaire,
  writeQuestionnaire,
  changeQuestionnaireStatus,
  getQuestionnaireResponse,
  writeQuestionnaireResponse,
  getQuestionnaireResponses
} from "./api/questionnaires.api.js";

const field =
  "border-input bg-background text-foreground mt-1 w-full min-w-0 rounded-xl border px-3.5 py-2.5 text-sm shadow-sm outline-none transition placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-60";
const idOf = (value) =>
  typeof value === "string" ? value : (value?.id ?? value?._id);
const blankQuestion = () => ({
  id: crypto.randomUUID(),
  prompt: "",
  type: "text",
  required: true,
  options: []
});
const blank = () => ({
  title: "",
  description: "",
  opensAt: null,
  closesAt: null,
  questions: [blankQuestion()],
  assignedTrainees: []
});
const when = (value) => (value ? new Date(value).toLocaleString() : "Not set");
function localTime(value) {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

/** Shares course selection with assessments while keeping ungraded responses separate. */
export function QuestionnairesPanel({ organizationId, courseId, role }) {
  const viewerId = useAuthStore((state) => state.user?.id ?? state.user?._id);
  return (
    <QuestionnaireWorkspace
      key={`${organizationId}:${courseId}:${viewerId}`}
      {...{ organizationId, courseId, role, viewerId }}
    />
  );
}
function QuestionnaireWorkspace({ organizationId, courseId, role, viewerId }) {
  const [params] = useSearchParams();
  const [page, setPage] = useState(1),
    [selected, setSelected] = useState(params.get("questionnaireId") ?? ""),
    [editor, setEditor] = useState(null),
    [action, setAction] = useState(null);
  const canManage = ["admin", "trainer"].includes(role),
    client = useQueryClient();
  const context = { organizationId, courseId };
  const list = useQuery({
    queryKey: ["questionnaires", organizationId, courseId, viewerId, page],
    queryFn: ({ signal }) => getQuestionnaires({ ...context, page, signal }),
    enabled: Boolean(organizationId && courseId)
  });
  const detail = useQuery({
    queryKey: ["questionnaire", organizationId, courseId, viewerId, selected],
    queryFn: ({ signal }) =>
      getQuestionnaire({ ...context, questionnaireId: selected, signal }),
    enabled: Boolean(
      organizationId && courseId && /^[a-f\d]{24}$/i.test(selected)
    )
  });
  async function refresh() {
    await Promise.all([
      client.invalidateQueries({
        queryKey: ["questionnaires", organizationId, courseId]
      }),
      client.invalidateQueries({
        queryKey: ["questionnaire", organizationId, courseId]
      }),
      client.invalidateQueries({
        queryKey: ["questionnaire-responses", organizationId, courseId]
      })
    ]);
  }
  const statusMutation = useMutation({
    mutationFn: () =>
      changeQuestionnaireStatus({
        ...context,
        questionnaireId: action.item.id,
        action: action.type,
        expectedRevision: action.item.revision
      }),
    onSuccess: async () => {
      setAction(null);
      await refresh();
    }
  });
  async function leaveEditor() {
    if (
      useDraftNavigationStore.getState().dirty &&
      !(await confirmAction("Your questionnaire draft has unsaved edits.", {
        title: "Discard questionnaire edits?",
        confirmLabel: "Discard edits",
        destructive: true
      }))
    )
      return;
    setEditor(null);
  }
  return (
    <section aria-label="Trainer questionnaires" className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Trainer questionnaires</h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Ungraded questions assigned to selected course learners. Responses
            do not affect assessment scores or certificates.
          </p>
        </div>
        {canManage && !editor && (
          <Button onClick={() => setEditor({ data: blank() })}>
            Create questionnaire
          </Button>
        )}
      </div>
      {editor ? (
        <ResponsivePanel
          open
          onOpenChange={(value) => {
            if (!value) {
              leaveEditor();
            }
          }}
          title={editor.id ? "Edit questionnaire" : "Create questionnaire"}
          busy={false}
          protectChanges={false}
          size="lg"
        >
          <QuestionnaireEditor
            key={editor.key ?? editor.id ?? "new"}
            {...context}
            initial={editor.data}
            questionnaireId={editor.id}
            onClose={leaveEditor}
            onReload={
              editor.id
                ? async () => {
                    const data = await getQuestionnaire({
                      ...context,
                      questionnaireId: editor.id
                    });
                    setEditor({
                      id: editor.id,
                      data,
                      key: crypto.randomUUID()
                    });
                  }
                : null
            }
            onSaved={async (item) => {
              setEditor(null);
              setSelected(item.id);
              await refresh();
            }}
          />
        </ResponsivePanel>
      ) : (
        <>
          <QueryState
            query={list}
            label="Loading questionnaires…"
            variant="questionnaireCards"
            rows={3}
          >
            <div className="grid gap-3 md:grid-cols-2">
              {list.data?.items?.map((item) => (
                <Card key={item.id} className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold break-words">{item.title}</h3>
                    <Badge
                      tone={item.status === "published" ? "success" : "neutral"}
                    >
                      {item.status}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground text-sm">
                    Deadline: {when(item.closesAt)}
                  </p>
                  {canManage && (
                    <p className="text-muted-foreground text-sm">
                      {item.submittedCount} submitted of {item.assignedCount}{" "}
                      assigned
                    </p>
                  )}
                  <Button
                    variant={selected === item.id ? "secondary" : "outline"}
                    onClick={async () => {
                      if (
                        useDraftNavigationStore.getState().dirty &&
                        !(await confirmAction(
                          "Your current questionnaire answers have not been saved.",
                          {
                            title: "Open another questionnaire?",
                            confirmLabel: "Discard and continue",
                            destructive: true
                          }
                        ))
                      )
                        return;
                      setSelected(item.id);
                    }}
                  >
                    Open questionnaire
                  </Button>
                </Card>
              ))}
            </div>
            {!list.data?.items?.length && (
              <Card>
                <p className="text-muted-foreground text-sm">
                  {canManage
                    ? "No questionnaires yet. Create a draft and select enrolled trainees."
                    : "No questionnaires have been assigned to you for this course."}
                </p>
              </Card>
            )}
            <Pagination
              page={page}
              {...list.data?.pagination}
              onChange={setPage}
              busy={list.isFetching}
            />
          </QueryState>
          {selected && (
            <ResponsivePanel
              open
              onOpenChange={async (value) => {
                if (!value) {
                  if (
                    !useDraftNavigationStore.getState().dirty ||
                    (await confirmAction(
                      "Your questionnaire answers have not been saved.",
                      {
                        title: "Discard unsaved answers?",
                        confirmLabel: "Discard answers",
                        destructive: true
                      }
                    ))
                  )
                    setSelected("");
                }
              }}
              title={"Questionnaire"}
              busy={false}
              protectChanges={false}
              size="lg"
            >
              <QueryState
                query={detail}
                label="Loading questionnaire…"
                variant="questionnaireDetails"
              >
                {detail.data && (
                  <Card className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h2 className="text-xl font-semibold break-words">
                        {detail.data.title}
                      </h2>
                      {canManage && detail.data.status === "draft" && (
                        <Button
                          variant="outline"
                          onClick={() =>
                            setEditor({ id: selected, data: detail.data })
                          }
                        >
                          Edit questionnaire draft
                        </Button>
                      )}
                    </div>
                    <p className="text-muted-foreground whitespace-pre-wrap">
                      {detail.data.description}
                    </p>
                    <p className="text-muted-foreground text-sm">
                      Opens: {when(detail.data.opensAt)} · Deadline:{" "}
                      {when(detail.data.closesAt)}
                    </p>
                    {canManage ? (
                      <>
                        <ol className="list-decimal space-y-2 pl-5">
                          {detail.data.questions.map((q) => (
                            <li key={q.id}>
                              {q.prompt}{" "}
                              <span className="text-muted-foreground text-xs">
                                ({q.type.replaceAll("_", " ")}
                                {q.required ? ", required" : ", optional"})
                              </span>
                            </li>
                          ))}
                        </ol>
                        <div className="flex flex-wrap gap-2">
                          {detail.data.status === "draft" && (
                            <Button
                              onClick={() => {
                                statusMutation.reset();
                                setAction({
                                  type: "publish",
                                  item: detail.data
                                });
                              }}
                            >
                              Publish questionnaire
                            </Button>
                          )}
                          {detail.data.status !== "archived" && (
                            <Button
                              variant="danger"
                              onClick={() => {
                                statusMutation.reset();
                                setAction({
                                  type: "archive",
                                  item: detail.data
                                });
                              }}
                            >
                              Archive questionnaire
                            </Button>
                          )}
                        </div>
                        <SubmittedResponses
                          key={selected}
                          {...context}
                          item={detail.data}
                          viewerId={viewerId}
                        />
                      </>
                    ) : (
                      <OwnResponse
                        key={selected}
                        {...context}
                        item={detail.data}
                        viewerId={viewerId}
                      />
                    )}
                  </Card>
                )}
              </QueryState>
            </ResponsivePanel>
          )}
        </>
      )}
      <ConfirmDialog
        open={Boolean(action)}
        onOpenChange={(open) => {
          if (!open) setAction(null);
        }}
        title={
          action?.type === "publish"
            ? "Publish this questionnaire?"
            : "Archive this questionnaire?"
        }
        description={
          statusMutation.isError
            ? statusMutation.error.message
            : action?.type === "publish"
              ? "Questions and selected assignments become fixed. Eligible assigned learners will be notified."
              : "New saves and submissions will stop. Submitted response history remains available."
        }
        confirmLabel={
          action?.type === "publish" ? "Confirm publication" : "Confirm archive"
        }
        destructive={action?.type === "archive"}
        pending={statusMutation.isPending}
        onConfirm={() => statusMutation.mutate()}
      />
      {statusMutation.isError && (
        <p role="alert" className="text-destructive text-sm">
          {statusMutation.error.message}
        </p>
      )}
    </section>
  );
}

function QuestionnaireEditor({
  organizationId,
  courseId,
  questionnaireId,
  initial,
  onSaved,
  onClose,
  onReload
}) {
  const [form, setForm] = useState(() => ({
    title: initial.title,
    description: initial.description,
    opensAt: initial.opensAt,
    closesAt: initial.closesAt,
    questions: structuredClone(initial.questions),
    assignedTrainees: [...initial.assignedTrainees]
  }));
  const [reloadError, setReloadError] = useState("");
  const [dirty, setDirty] = useState(false),
    [page, setPage] = useState(1),
    [remove, setRemove] = useState(null);
  const enrollments = useEnrollments({
    organizationId,
    courseId,
    page,
    limit: 20
  });
  const mutation = useMutation({
    mutationFn: () =>
      writeQuestionnaire({
        organizationId,
        courseId,
        questionnaireId,
        payload: {
          ...form,
          ...(questionnaireId && { expectedRevision: initial.revision })
        }
      }),
    onSuccess: async (item) => {
      setDirty(false);
      await onSaved(item);
    }
  });
  function updateQuestion(id, updates) {
    setDirty(true);
    setForm((current) => ({
      ...current,
      questions: current.questions.map((q) =>
        q.id === id ? { ...q, ...updates } : q
      )
    }));
  }
  return (
    <Card className="space-y-4">
      <h3 className="font-semibold">
        {questionnaireId
          ? "Edit questionnaire draft"
          : "New questionnaire draft"}
      </h3>
      <form
        className="space-y-5"
        onChange={() => setDirty(true)}
        onSubmit={(event) => {
          event.preventDefault();
          mutation.mutate();
        }}
      >
        <fieldset disabled={mutation.isPending} className="space-y-5">
          <label className="block text-sm">
            Questionnaire title
            <input
              required
              minLength={3}
              maxLength={200}
              className={field}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </label>
          <label className="block text-sm">
            Questionnaire instructions
            <textarea
              maxLength={2000}
              className={field}
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              ["opensAt", "Questionnaire opens"],
              ["closesAt", "Questionnaire deadline"]
            ].map(([name, label]) => (
              <label key={name} className="block text-sm">
                {label}
                <input
                  type="datetime-local"
                  className={field}
                  value={localTime(form[name])}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      [name]: e.target.value
                        ? new Date(e.target.value).toISOString()
                        : null
                    })
                  }
                />
              </label>
            ))}
          </div>
          <section aria-label="Assign questionnaire" className="space-y-3">
            <h4 className="font-medium">
              Assign enrolled trainees ({form.assignedTrainees.length}/200)
            </h4>
            <p className="text-muted-foreground text-xs">
              Choose individual learners. Eligibility is checked again when
              publishing.
            </p>
            <Button
              variant="outline"
              disabled={!form.assignedTrainees.length}
              onClick={async () => {
                if (
                  !(await confirmAction(
                    "All enrolled trainees will be removed from this questionnaire draft.",
                    {
                      title: "Clear questionnaire assignments?",
                      confirmLabel: "Clear assignments",
                      destructive: true
                    }
                  ))
                )
                  return;
                setDirty(true);
                setForm({ ...form, assignedTrainees: [] });
              }}
            >
              Clear questionnaire assignments
            </Button>
            <QueryState
              query={enrollments}
              label="Loading questionnaire assignments"
              variant="questionnaireAssignmentRows"
              rows={4}
            >
              {enrollments.data?.items?.map((item) => {
                const trainee = idOf(item.trainee);
                const eligible = [
                  "enrolled",
                  "in_progress",
                  "completed"
                ].includes(item.status);
                return (
                  <label
                    key={item.id ?? item._id}
                    className="flex items-center gap-2 text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={form.assignedTrainees.includes(trainee)}
                      disabled={
                        !form.assignedTrainees.includes(trainee) &&
                        (form.assignedTrainees.length >= 200 || !eligible)
                      }
                      onChange={(e) =>
                        setForm({
                          ...form,
                          assignedTrainees: e.target.checked
                            ? [...form.assignedTrainees, trainee]
                            : form.assignedTrainees.filter(
                                (id) => id !== trainee
                              )
                        })
                      }
                    />
                    <MemberIdentity
                      member={item.trainee}
                      link={false}
                      fallback="Learner name unavailable"
                    />
                    {!eligible && (
                      <span className="text-muted-foreground">
                        ({item.status})
                      </span>
                    )}
                  </label>
                );
              })}
              <Pagination
                page={page}
                {...enrollments.data?.pagination}
                onChange={setPage}
                busy={enrollments.isFetching}
              />
            </QueryState>
          </section>
          {form.questions.map((q, index) => (
            <section
              key={q.id}
              className="border-border space-y-3 rounded-lg border p-4"
            >
              <label className="block text-sm">
                Questionnaire question {index + 1}
                <input
                  required
                  minLength={2}
                  maxLength={1000}
                  className={field}
                  value={q.prompt}
                  onChange={(e) =>
                    updateQuestion(q.id, { prompt: e.target.value })
                  }
                />
              </label>
              <label className="block text-sm">
                Question {index + 1} response type
                <select
                  className={field}
                  value={q.type}
                  onChange={(e) =>
                    updateQuestion(q.id, {
                      type: e.target.value,
                      options:
                        e.target.value === "single_choice" ? ["", ""] : []
                    })
                  }
                >
                  <option value="text">Written response</option>
                  <option value="single_choice">Single choice</option>
                  <option value="rating">Rating (1–5)</option>
                </select>
              </label>
              {q.type === "single_choice" && (
                <label className="block text-sm">
                  Question {index + 1} choices (one per line)
                  <textarea
                    required
                    className={field}
                    value={q.options.join("\n")}
                    onChange={(e) =>
                      updateQuestion(q.id, {
                        options: e.target.value.split("\n")
                      })
                    }
                  />
                </label>
              )}
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={q.required}
                  onChange={(e) =>
                    updateQuestion(q.id, { required: e.target.checked })
                  }
                />
                Required response
              </label>
              <Button
                variant="ghost"
                disabled={form.questions.length <= 1}
                onClick={() => setRemove(q.id)}
              >
                Remove questionnaire question {index + 1}
              </Button>
            </section>
          ))}
          <Button
            variant="outline"
            disabled={form.questions.length >= 50}
            onClick={() => {
              setDirty(true);
              setForm({
                ...form,
                questions: [...form.questions, blankQuestion()]
              });
            }}
          >
            Add questionnaire question
          </Button>
          {mutation.isError && (
            <p role="alert" className="text-destructive text-sm">
              {mutation.error.message}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" loading={mutation.isPending}>
              {questionnaireId
                ? "Save questionnaire draft"
                : "Create questionnaire draft"}
            </Button>
            <Button variant="outline" onClick={onClose}>
              Cancel questionnaire edits
            </Button>
          </div>
        </fieldset>
      </form>
      {onReload && (
        <Button
          variant="outline"
          disabled={mutation.isPending}
          onClick={async () => {
            if (
              dirty &&
              !(await confirmAction(
                "Your unsaved questionnaire edits will be replaced by the latest saved draft.",
                {
                  title: "Reload questionnaire draft?",
                  confirmLabel: "Reload draft",
                  destructive: true
                }
              ))
            )
              return;
            try {
              await onReload();
            } catch (error) {
              setReloadError(error.message);
            }
          }}
        >
          Reload questionnaire draft
        </Button>
      )}
      {reloadError && (
        <p role="alert" className="text-destructive text-sm">
          {reloadError}
        </p>
      )}
      <UnsavedChangesGuard dirty={dirty} />
      <ConfirmDialog
        open={Boolean(remove)}
        onOpenChange={(open) => {
          if (!open) setRemove(null);
        }}
        title="Remove this question?"
        description="This removes the question from your unpublished draft."
        confirmLabel="Remove question"
        destructive
        onConfirm={() => {
          setDirty(true);
          setForm({
            ...form,
            questions: form.questions.filter((q) => q.id !== remove)
          });
          setRemove(null);
        }}
      />
    </Card>
  );
}

function OwnResponse({ organizationId, courseId, item, viewerId }) {
  const query = useQuery({
    queryKey: [
      "questionnaire-own-response",
      organizationId,
      courseId,
      viewerId,
      item.id
    ],
    queryFn: ({ signal }) =>
      getQuestionnaireResponse({
        organizationId,
        courseId,
        questionnaireId: item.id,
        signal
      })
  });
  return (
    <QueryState
      query={{
        ...query,
        isError:
          query.isError &&
          (query.data === undefined ||
            [401, 403, 404].includes(query.error?.status))
      }}
      label="Loading assessment assignment details"
      variant="questionnaireAssignmentDetails"
      label="Loading your questionnaire response…"
    >
      {query.data !== undefined && (
        <ResponseForm {...{ organizationId, courseId, item, query }} />
      )}
      {query.isError && (
        <p role="alert" className="text-destructive text-sm">
          {query.error.message}
        </p>
      )}
    </QueryState>
  );
}
function ResponseForm({ organizationId, courseId, item, query }) {
  const client = useQueryClient();
  const [answers, setAnswers] = useState(() =>
      Object.fromEntries(
        (query.data?.answers ?? []).map((a) => [a.questionId, a.value])
      )
    ),
    [revision, setRevision] = useState(query.data?.revision ?? 0),
    [submitted, setSubmitted] = useState(query.data?.status === "submitted"),
    [dirty, setDirty] = useState(false),
    [confirm, setConfirm] = useState(false),
    [message, setMessage] = useState("");
  const open =
    item.status === "published" &&
    (!item.opensAt || new Date(item.opensAt) <= new Date()) &&
    (!item.closesAt || new Date(item.closesAt) > new Date());
  const mutation = useMutation({
    mutationFn: (submit) =>
      writeQuestionnaireResponse({
        organizationId,
        courseId,
        questionnaireId: item.id,
        submit,
        payload: {
          expectedRevision: revision,
          answers: item.questions.map((q) => ({
            questionId: q.id,
            value: answers[q.id] ?? null
          }))
        }
      }),
    onSuccess: async (response) => {
      setRevision(response.revision);
      setDirty(false);
      setSubmitted(response.status === "submitted");
      setConfirm(false);
      setMessage(
        response.status === "submitted"
          ? "Your questionnaire response has been submitted."
          : "Your questionnaire draft has been saved."
      );
      await client.invalidateQueries({
        queryKey: ["questionnaire-own-response", organizationId, courseId]
      });
    }
  });
  async function reload() {
    if (
      dirty &&
      !(await confirmAction(
        "Your current answers will be replaced with the latest saved response.",
        {
          title: "Reload saved answers?",
          confirmLabel: "Reload answers",
          destructive: true
        }
      ))
    )
      return;
    const result = await query.refetch();
    if (result.error) return;
    setAnswers(
      Object.fromEntries(
        (result.data?.answers ?? []).map((a) => [a.questionId, a.value])
      )
    );
    setRevision(result.data?.revision ?? 0);
    setSubmitted(result.data?.status === "submitted");
    setDirty(false);
    mutation.reset();
  }
  return (
    <div className="space-y-4">
      {submitted && (
        <p role="status" className="text-sm">
          Submitted response · {when(query.data?.submittedAt)}. Your response is
          final.
        </p>
      )}
      {!open && !submitted && (
        <p role="status" className="text-muted-foreground text-sm">
          This questionnaire is not open for responses. Your saved draft remains
          available.
        </p>
      )}
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setConfirm(true);
        }}
      >
        <fieldset
          className="space-y-4"
          disabled={submitted || !open || mutation.isPending}
        >
          {item.questions.map((q, index) => (
            <label key={q.id} className="block text-sm">
              <span className="font-medium">
                {index + 1}. {q.prompt}
                {q.required ? " (required)" : " (optional)"}
              </span>
              {q.type === "text" ? (
                <textarea
                  className={field}
                  maxLength={4000}
                  required={q.required}
                  value={answers[q.id] ?? ""}
                  onChange={(e) => {
                    setDirty(true);
                    setMessage("");
                    setAnswers({ ...answers, [q.id]: e.target.value });
                  }}
                />
              ) : (
                <select
                  required={q.required}
                  className={field}
                  value={answers[q.id] ?? ""}
                  onChange={(e) => {
                    setDirty(true);
                    setMessage("");
                    setAnswers({
                      ...answers,
                      [q.id]:
                        e.target.value === ""
                          ? null
                          : q.type === "rating"
                            ? Number(e.target.value)
                            : e.target.value
                    });
                  }}
                >
                  <option value="">Select a response</option>
                  {(q.type === "rating" ? [1, 2, 3, 4, 5] : q.options).map(
                    (option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    )
                  )}
                </select>
              )}
            </label>
          ))}
          {!submitted && open && (
            <div className="flex flex-wrap gap-3">
              <Button
                variant="outline"
                onClick={() => mutation.mutate(false)}
                loading={mutation.isPending}
              >
                Save questionnaire answers
              </Button>
              <Button type="submit" disabled={mutation.isPending}>
                Submit questionnaire response
              </Button>
            </div>
          )}
        </fieldset>
      </form>
      {mutation.isError && (
        <p role="alert" className="text-destructive text-sm">
          {mutation.error.message}
        </p>
      )}
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
      {!submitted && (
        <Button
          variant="outline"
          disabled={mutation.isPending}
          onClick={reload}
        >
          Reload saved questionnaire response
        </Button>
      )}
      <UnsavedChangesGuard dirty={dirty && !submitted} />
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Submit this questionnaire response?"
        description={
          mutation.isError
            ? mutation.error.message
            : "Your response will be final and visible to the authorized course trainer and organization administrators."
        }
        confirmLabel="Confirm response submission"
        pending={mutation.isPending}
        onConfirm={() => mutation.mutate(true)}
      />
    </div>
  );
}
function SubmittedResponses({ organizationId, courseId, item, viewerId }) {
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: [
      "questionnaire-responses",
      organizationId,
      courseId,
      viewerId,
      item.id,
      page
    ],
    queryFn: ({ signal }) =>
      getQuestionnaireResponses({
        organizationId,
        courseId,
        questionnaireId: item.id,
        page,
        signal
      })
  });
  return (
    <section
      aria-label="Questionnaire response report"
      className="border-border space-y-4 border-t pt-5"
    >
      <h3 className="font-semibold">Submitted response report</h3>
      <QueryState
        query={query}
        label="Loading response report"
        variant="table"
        rows={5}
        columns={5}
      >
        {query.data && (
          <>
            <p className="text-muted-foreground text-sm">
              {query.data.summary.submitted} submitted ·{" "}
              {query.data.summary.pending} pending ·{" "}
              {query.data.summary.assigned} assigned. Learners' draft answers
              are private.
            </p>
            {query.data.items.map((response) => (
              <Card key={response._id} className="space-y-3">
                <h4 className="font-semibold">
                  {[response.trainee?.firstName, response.trainee?.lastName]
                    .filter(Boolean)
                    .join(" ") || "Course learner"}
                </h4>
                <p className="text-muted-foreground text-xs">
                  Submitted {when(response.submittedAt)}
                </p>
                <dl className="space-y-3">
                  {item.questions.map((q) => (
                    <div key={q.id}>
                      <dt className="text-sm font-medium">{q.prompt}</dt>
                      <dd className="text-muted-foreground mt-1 text-sm break-words whitespace-pre-wrap">
                        {String(
                          response.answers.find((a) => a.questionId === q.id)
                            ?.value ?? "No response"
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              </Card>
            ))}
            <Pagination
              page={page}
              {...query.data.pagination}
              onChange={setPage}
              busy={query.isFetching}
            />
          </>
        )}
      </QueryState>
    </section>
  );
}
