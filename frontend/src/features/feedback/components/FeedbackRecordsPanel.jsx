import { MemberIdentity } from "@/components/shared/MemberIdentity.jsx";
import { FeedbackReviewPanel } from "./FeedbackReviewPanel.jsx";
import { useAuthStore } from "@/stores/auth.store.js";
import { useState } from "react";
import { toast } from "sonner";

import { DataTable } from "@/components/shared/DataTable.jsx";
import { TableActionsMenu } from "@/components/shared/TableActionsMenu.jsx";
import {
  DataToolbar,
  DataToolbarSelect
} from "@/components/shared/DataToolbar.jsx";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";
import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { CheckCircle2, EyeOff, MessageSquare } from "@/components/ui/icons.jsx";
import {
  SectionSkeleton,
  TableSkeleton
} from "@/components/shared/ContentSkeleton.jsx";
import { FEEDBACK_STATUSES } from "@/features/feedback/schemas/feedback.schema.js";
import {
  useFeedbackRecords,
  useUpdateFeedbackStatus
} from "@/features/feedback/hooks/useFeedback.js";

/** Returns a supported Badge tone for a feedback visibility status. */
function getStatusTone(status) {
  return status === "submitted" ? "success" : "warning";
}

/** Shows moderation state with an icon and a readable label. */
function FeedbackStatusBadge({ status }) {
  const Icon = status === "submitted" ? CheckCircle2 : EyeOff;

  return (
    <Badge
      tone={getStatusTone(status)}
      className="inline-flex items-center gap-1.5 whitespace-nowrap capitalize"
    >
      <Icon size={13} aria-hidden="true" />
      {status}
    </Badge>
  );
}

/** Safely formats a populated user reference or an unpopulated identifier. */
function getPersonName(person) {
  return <MemberIdentity member={person} fallback="Name unavailable" />;
}

/** Displays a populated course title when available. */
function getCourseName(course) {
  if (!course) return "Unknown course";

  if (typeof course === "string") {
    return "Course title unavailable";
  }

  return course.title || "Course title unavailable";
}

/**
 * Displays organisation-scoped feedback records.
 *
 * Backend role checks remain authoritative. Only administrators receive
 * the moderation controls; trainers and trainees see their permitted
 * submitted feedback records.
 */
export function FeedbackRecordsPanel({
  organizationId,
  role,
  courseId,
  pageSize = 10
}) {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [selectedFeedbackId, setSelectedFeedbackId] = useState("");
  const [view, setView] = useCollectionViewMode("feedback-records");

  const [editing, setEditing] = useState(false);
  const viewer = useAuthStore((state) => state.user?.id ?? state.user?._id);
  const canEdit = (record) =>
    role === "trainee" &&
    viewer &&
    String(
      typeof record.trainee === "object"
        ? (record.trainee?.id ?? record.trainee?._id)
        : record.trainee
    ) === String(viewer);
  const canModerate = role === "admin";

  const feedbackQuery = useFeedbackRecords({
    organizationId,
    courseId,
    status: canModerate ? status || undefined : undefined,
    page,
    limit: pageSize,
    sortBy: "createdAt",
    sortOrder: "desc"
  });

  const updateStatus = useUpdateFeedbackStatus();

  const records = feedbackQuery.data?.items ?? [];
  const pagination = feedbackQuery.data?.pagination;
  const totalPages = Math.max(1, Number(pagination?.totalPages) || 1);

  const handleStatusChange = async (feedbackId, nextStatus) => {
    try {
      await updateStatus.mutateAsync({
        organizationId,
        feedbackId,
        status: nextStatus
      });

      toast.success(
        nextStatus === "hidden" ? "Feedback hidden." : "Feedback restored."
      );
    } catch (error) {
      toast.error(
        error?.response?.data?.message ?? "Unable to update feedback status."
      );
    }
  };

  if (!organizationId) {
    return (
      <Card>
        <p className="text-muted-foreground text-sm">
          Select an organisation to view feedback.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <DataToolbar
        filters={
          canModerate ? (
            <DataToolbarSelect
              label="Filter feedback by status"
              visibleLabel="Status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              {FEEDBACK_STATUSES.map((item) => (
                <option key={item} value={item}>
                  {item === "submitted" ? "Submitted" : "Hidden"}
                </option>
              ))}
            </DataToolbarSelect>
          ) : null
        }
        resultCount={records.length}
        totalCount={pagination?.total}
        resultLabel="reviews"
        isBusy={feedbackQuery.isFetching}
        view={view}
        onViewChange={setView}
        viewLabel="Feedback layout"
        hasActiveFilters={Boolean(canModerate && status)}
        onClearFilters={() => {
          setStatus("");
          setPage(1);
        }}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => feedbackQuery.refetch()}
            disabled={feedbackQuery.isFetching}
          >
            {feedbackQuery.isFetching ? "Refreshing…" : "Refresh"}
          </Button>
        }
      />

      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-foreground text-base font-semibold">
              Course feedback
            </h2>
            <p className="text-muted-foreground mt-1 text-sm">
              Feedback records available to your organisation role.
            </p>
          </div>
        </div>

        {feedbackQuery.isPending &&
          (view === "list" ? (
            <TableSkeleton
              label="Loading feedback records"
              rows={4}
              columns={5}
            />
          ) : (
            <SectionSkeleton
              label="Loading feedback records"
              variant="feedbackCards"
            />
          ))}

        {feedbackQuery.isError && (
          <div className="border-destructive/30 bg-destructive/5 flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-destructive text-sm leading-6">
              Unable to load feedback records.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => feedbackQuery.refetch()}
            >
              Retry
            </Button>
          </div>
        )}

        {!feedbackQuery.isPending &&
          !feedbackQuery.isError &&
          records.length === 0 && (
            <div className="border-border bg-muted/10 flex flex-col items-center justify-center rounded-xl border border-dashed px-5 py-9 text-center">
              <span className="bg-muted text-muted-foreground flex size-10 items-center justify-center rounded-xl">
                <MessageSquare size={18} aria-hidden="true" />
              </span>
              <p className="text-foreground mt-3 text-sm font-medium">
                No feedback records found.
              </p>
            </div>
          )}

        {records.length > 0 && (
          <DataTable
            caption="Course feedback records"
            minWidth="72rem"
            view={view}
            rows={records}
            getRowKey={(record) => record.id ?? record._id}
            columns={[
              {
                key: "course",
                label: "Course",
                rowHeader: true,
                cellClassName: "min-w-44",
                render: (record) => getCourseName(record.course)
              },
              {
                key: "trainee",
                label: "Trainee",
                cellClassName: "min-w-36",
                render: (record) => getPersonName(record.trainee)
              },
              ...(role !== "trainer"
                ? [
                    {
                      key: "trainer",
                      label: "Trainer",
                      cellClassName: "min-w-36",
                      render: (record) => getPersonName(record.trainer)
                    }
                  ]
                : []),
              {
                key: "rating",
                label: "Rating",
                numeric: true,
                render: (record) => `${record.rating ?? "—"} / 5`
              },
              {
                key: "status",
                label: "Status",
                render: (record) => (
                  <FeedbackStatusBadge status={record.status} />
                )
              },
              {
                key: "comment",
                label: "Review",
                cellClassName: "min-w-52 max-w-80",
                render: (record) => (
                  <p className="line-clamp-2 whitespace-pre-wrap">
                    {record.comment || "No written comment."}
                  </p>
                )
              },
              {
                key: "createdAt",
                label: "Submitted",
                render: (record) =>
                  record.createdAt
                    ? new Date(record.createdAt).toLocaleDateString()
                    : "Date unavailable"
              },
              {
                key: "actions",
                label: "Actions",
                actionMenu: false,
                cellClassName: "min-w-56",
                render: (record) => {
                  const feedbackId = record.id ?? record._id;
                  const isHidden = record.status === "hidden";
                  return (
                    <TableActionsMenu
                      label={`Actions for ${getCourseName(record.course)} review`}
                      primary={
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditing(false);
                            setSelectedFeedbackId(feedbackId);
                          }}
                        >
                          View review
                        </Button>
                      }
                      actions={[
                        canEdit(record) && {
                          label: "Edit review",
                          onSelect: () => {
                            setEditing(true);
                            setSelectedFeedbackId(feedbackId);
                          }
                        },
                        canModerate && {
                          label: isHidden ? "Restore review" : "Hide review",
                          disabled: updateStatus.isPending,
                          danger: !isHidden,
                          onSelect: () =>
                            handleStatusChange(
                              feedbackId,
                              isHidden ? "submitted" : "hidden"
                            )
                        }
                      ]}
                    />
                  );
                }
              }
            ]}
          />
        )}

        {selectedFeedbackId && (
          <FeedbackReviewPanel
            key={selectedFeedbackId}
            organizationId={organizationId}
            feedbackId={selectedFeedbackId}
            record={records.find(
              (record) => (record.id ?? record._id) === selectedFeedbackId
            )}
            role={role}
            initialEditing={editing}
            onClose={() => setSelectedFeedbackId("")}
          />
        )}

        {pagination && totalPages > 1 && (
          <div className="border-border flex items-center justify-between border-t pt-4">
            <p className="text-muted-foreground text-xs">
              Page {page} of {totalPages}
              {Number.isFinite(pagination.total) &&
                ` · ${pagination.total} records`}
            </p>

            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1 || feedbackQuery.isFetching}
                onClick={() => setPage((current) => current - 1)}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages || feedbackQuery.isFetching}
                onClick={() => setPage((current) => current + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
