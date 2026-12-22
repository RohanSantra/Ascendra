import { ResponsivePanel } from "@/components/shared/ResponsivePanel.jsx";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  getBankQuestions,
  getBankQuestion,
  writeBankQuestion,
  archiveBankQuestion
} from "./api/questionBank.api.js";
import { questionSchema } from "./schemas/assessment.schema.js";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog.jsx";
import { confirmAction } from "@/lib/ui/confirmationQueue.js";
import { useAuthStore } from "@/stores/auth.store.js";
import { Button } from "@/components/ui/Button.jsx";
import { Pagination } from "@/components/shared/Pagination.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";
const field =
  "border-input bg-background text-foreground w-full rounded-xl border px-3.5 py-2.5 text-sm shadow-sm outline-none transition placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-60";

export function QuestionBankPanel({
  organizationId,
  courseId,
  subject,
  questions,
  onAdd,
  onDirtyChange = () => {}
}) {
  const [bankOpen, setBankOpen] = useState(false);
  const [page, setPage] = useState(1),
    [difficulty, setDifficulty] = useState("medium"),
    [topic, setTopic] = useState("");
  const [search, setSearch] = useState(""),
    [draftSearch, setDraftSearch] = useState(""),
    [subjectFilter, setSubjectFilter] = useState(""),
    [editing, setEditing] = useState(null),
    [archiving, setArchiving] = useState(null);
  const viewer = useAuthStore((state) => state.user?.id ?? state.user?._id);
  const client = useQueryClient();
  const query = useQuery({
    queryKey: [
      "question-bank",
      organizationId,
      courseId,
      viewer,
      page,
      difficulty,
      subjectFilter,
      search
    ],
    queryFn: ({ signal }) =>
      getBankQuestions({
        organizationId,
        courseId,
        signal,
        page,
        limit: 5,
        ...(difficulty && { difficulty }),
        ...(subjectFilter && { subject: subjectFilter }),
        ...(search && { search })
      })
  });
  const mutation = useMutation({
    mutationFn: ({ question, archive }) =>
      archive
        ? archiveBankQuestion({ organizationId, courseId, id: archive })
        : writeBankQuestion({
            organizationId,
            courseId,
            payload: {
              subject: subject ?? "",
              topic,
              difficulty: difficulty || "medium",
              question
            }
          }),
    onSuccess: () => {
      client.invalidateQueries({
        queryKey: ["question-bank", organizationId, courseId]
      });
      toast.success("Question bank updated.");
      setArchiving(null);
    },
    onError: (error) => toast.error(error.message)
  });
  return (
    <>
      <Button type="button" variant="outline" onClick={() => setBankOpen(true)}>
        Reusable question bank
      </Button>
      <ResponsivePanel
        open={bankOpen}
        onOpenChange={async (value) => {
          if (
            !value &&
            (!editing ||
              (await confirmAction(
                "Your unsaved question-bank edits will be discarded.",
                {
                  title: "Discard bank edits?",
                  confirmLabel: "Discard edits",
                  destructive: true
                }
              )))
          ) {
            setEditing(null);
            onDirtyChange(false);
            setBankOpen(false);
          }
        }}
        title="Reusable question bank"
        description="Find reusable questions or save a copy from the current draft."
        size="xl"
      >
        <div className="mt-4 space-y-4">
          <p className="text-muted-foreground text-xs">
            Save complete questions from this draft, or add a copy from the
            bank. Published assessments and attempts keep their own snapshots.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span>Difficulty</span>
              <select
                className={field}
                value={difficulty}
                onChange={(event) => {
                  setDifficulty(event.target.value);
                  setPage(1);
                }}
              >
                <option value="">All difficulties</option>
                {["easy", "medium", "hard"].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-sm">
              <span>Topic for saved questions</span>
              <input
                className={field}
                maxLength={200}
                value={topic}
                onChange={(event) => setTopic(event.target.value)}
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-3">
            <label className="min-w-0 flex-1 text-sm">
              Search questions or topics
              <input
                className={field}
                maxLength={100}
                value={draftSearch}
                onChange={(event) => setDraftSearch(event.target.value)}
              />
            </label>
            <label className="min-w-0 flex-1 text-sm">
              Bank subject filter
              <input
                className={field}
                maxLength={200}
                value={subjectFilter}
                onChange={(event) => {
                  setSubjectFilter(event.target.value);
                  setPage(1);
                }}
              />
            </label>
            <Button
              onClick={() => {
                setSearch(draftSearch.trim());
                setPage(1);
              }}
            >
              Search question bank
            </Button>
          </div>
          {editing && (
            <ResponsivePanel
              open
              onOpenChange={async (value) => {
                if (!value) {
                  setEditing(null);
                  onDirtyChange(false);
                }
              }}
              title={"Edit bank question"}
              busy={false}
              protectChanges={true}
              size="lg"
            >
              <BankQuestionEditor
                key={editing._id}
                item={editing}
                organizationId={organizationId}
                courseId={courseId}
                onDirtyChange={onDirtyChange}
                onClose={() => {
                  setEditing(null);
                  onDirtyChange(false);
                }}
                onSaved={() => {
                  setEditing(null);
                  onDirtyChange(false);
                  client.invalidateQueries({
                    queryKey: ["question-bank", organizationId, courseId]
                  });
                }}
              />
            </ResponsivePanel>
          )}
          <div className="flex flex-wrap gap-2">
            {questions.map((question, index) => (
              <Button
                key={question.questionId}
                size="sm"
                variant="outline"
                disabled={mutation.isPending}
                onClick={() => mutation.mutate({ question })}
              >
                Save draft question {index + 1} to bank
              </Button>
            ))}
          </div>
          <QueryState
            query={query}
            label="Loading question bank"
            variant="table"
            rows={5}
            columns={5}
          >
            {query.data?.items?.map((item) => (
              <div
                key={item._id}
                className="border-border space-y-2 border-t py-3"
              >
                <p className="text-sm font-medium">
                  {item.question.questionText}
                </p>
                <p className="text-muted-foreground text-xs">
                  {item.subject || "General"} · {item.topic || "No topic"} ·{" "}
                  {item.difficulty} · {item.question.marks} marks
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    disabled={Boolean(editing)}
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      onAdd({
                        ...structuredClone(item.question),
                        questionId: crypto.randomUUID()
                      })
                    }
                  >
                    Add a copy to assessment
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={Boolean(editing)}
                    onClick={() => setEditing(item)}
                  >
                    Edit bank question
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={mutation.isPending}
                    onClick={() => {
                      mutation.reset();
                      setArchiving(item._id);
                    }}
                  >
                    Archive bank entry
                  </Button>
                </div>
              </div>
            ))}
            {!query.data?.items?.length && (
              <p className="text-muted-foreground text-sm">
                No reusable questions at this difficulty yet.
              </p>
            )}
            <Pagination
              page={page}
              {...query.data?.pagination}
              onChange={setPage}
              busy={query.isFetching}
            />
          </QueryState>
        </div>
        <ConfirmDialog
          open={Boolean(archiving)}
          onOpenChange={(open) => {
            if (!open) setArchiving(null);
          }}
          title="Archive this reusable question?"
          description={
            mutation.isError
              ? mutation.error.message
              : "Existing assessment copies and attempt history will be retained."
          }
          confirmLabel="Archive question"
          destructive
          pending={mutation.isPending}
          onConfirm={() => mutation.mutate({ archive: archiving })}
        />
      </ResponsivePanel>
    </>
  );
}

function BankQuestionEditor({
  item,
  organizationId,
  courseId,
  onSaved,
  onClose,
  onDirtyChange
}) {
  const [revision, setRevision] = useState(item.revision ?? 0);
  const [question, setQuestion] = useState(() =>
      structuredClone(item.question)
    ),
    [metadata, setMetadata] = useState({
      subject: item.subject,
      topic: item.topic,
      difficulty: item.difficulty
    }),
    [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: () =>
      writeBankQuestion({
        organizationId,
        courseId,
        id: item._id,
        payload: { ...metadata, question, expectedRevision: revision }
      }),
    onSuccess: onSaved
  });
  function update(changes) {
    onDirtyChange(true);
    setQuestion({ ...question, ...changes });
  }
  async function reload() {
    if (
      !(await confirmAction(
        "Your current edits will be replaced by the latest saved question.",
        {
          title: "Reload saved question?",
          confirmLabel: "Reload question",
          destructive: true
        }
      ))
    )
      return;
    try {
      const latest = await getBankQuestion({
        organizationId,
        courseId,
        id: item._id
      });
      setQuestion(structuredClone(latest.question));
      setMetadata({
        subject: latest.subject,
        topic: latest.topic,
        difficulty: latest.difficulty
      });
      setRevision(latest.revision ?? 0);
      setError("");
      mutation.reset();
      onDirtyChange(false);
    } catch (failure) {
      setError(failure.message);
    }
  }
  return (
    <form
      aria-label="Edit reusable question"
      className="border-border space-y-3 rounded-lg border p-4"
      onChange={() => onDirtyChange(true)}
      onSubmit={(event) => {
        event.preventDefault();
        const result = questionSchema.safeParse(question);
        if (!result.success) {
          setError(result.error.issues[0].message);
          return;
        }
        setError("");
        mutation.mutate();
      }}
    >
      <fieldset disabled={mutation.isPending} className="space-y-3">
        <h3 className="font-semibold">Edit reusable question</h3>
        <Button variant="outline" onClick={reload}>
          Reload bank question
        </Button>
        <label className="block text-sm">
          Bank question text
          <textarea
            required
            maxLength={3000}
            className={field}
            value={question.questionText}
            onChange={(e) => update({ questionText: e.target.value })}
          />
        </label>
        {question.options.map((option, index) => (
          <div key={option.optionId} className="flex items-end gap-2">
            <label className="min-w-0 flex-1 text-sm">
              Bank option {index + 1}
              <input
                required
                maxLength={1000}
                className={field}
                value={option.text}
                onChange={(e) =>
                  update({
                    options: question.options.map((o) =>
                      o.optionId === option.optionId
                        ? { ...o, text: e.target.value }
                        : o
                    )
                  })
                }
              />
            </label>
            <Button
              variant="ghost"
              disabled={question.options.length <= 2}
              onClick={() => {
                const options = question.options.filter(
                  (o) => o.optionId !== option.optionId
                );
                update({
                  options,
                  correctOptionId:
                    question.correctOptionId === option.optionId
                      ? options[0].optionId
                      : question.correctOptionId
                });
              }}
            >
              Remove bank option {index + 1}
            </Button>
          </div>
        ))}
        <Button
          variant="outline"
          disabled={question.options.length >= 10}
          onClick={() =>
            update({
              options: [
                ...question.options,
                { optionId: crypto.randomUUID(), text: "" }
              ]
            })
          }
        >
          Add bank option
        </Button>
        <label className="block text-sm">
          Bank correct option
          <select
            className={field}
            value={question.correctOptionId}
            onChange={(e) => update({ correctOptionId: e.target.value })}
          >
            {question.options.map((o, i) => (
              <option key={o.optionId} value={o.optionId}>
                Option {i + 1}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          Bank marks
          <input
            type="number"
            min="0.01"
            step="0.01"
            className={field}
            value={question.marks}
            onChange={(e) => update({ marks: Number(e.target.value) })}
          />
        </label>
        <label className="block text-sm">
          Bank explanation
          <textarea
            maxLength={2000}
            className={field}
            value={question.explanation ?? ""}
            onChange={(e) => update({ explanation: e.target.value })}
          />
        </label>
        {[
          ["subject", "Bank subject"],
          ["topic", "Bank topic"]
        ].map(([name, label]) => (
          <label key={name} className="block text-sm">
            {label}
            <input
              maxLength={200}
              className={field}
              value={metadata[name]}
              onChange={(e) =>
                setMetadata({ ...metadata, [name]: e.target.value })
              }
            />
          </label>
        ))}
        <label className="block text-sm">
          Bank difficulty
          <select
            className={field}
            value={metadata.difficulty}
            onChange={(e) =>
              setMetadata({ ...metadata, difficulty: e.target.value })
            }
          >
            {["easy", "medium", "hard"].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        {(error || mutation.isError) && (
          <p role="alert" className="text-destructive text-sm">
            {error || mutation.error.message}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" loading={mutation.isPending}>
            Save bank question
          </Button>
          <Button
            variant="outline"
            onClick={async () => {
              if (
                await confirmAction(
                  "Your unsaved question-bank edits will be discarded.",
                  {
                    title: "Discard bank edits?",
                    confirmLabel: "Discard edits",
                    destructive: true
                  }
                )
              )
                onClose();
            }}
          >
            Cancel bank edits
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
