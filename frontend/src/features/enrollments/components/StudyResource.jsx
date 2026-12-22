import { useCallback, useEffect, useRef, useState } from "react";
import { BookOpen, PlayCircle } from "@/components/ui/icons.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";
import { VideoPlayer } from "@/components/shared/VideoPlayer.jsx";
import {
  useCourseMaterial,
  useCourseMaterialAccess
} from "@/features/courseMaterials/hooks/useCourseMaterials.js";
import {
  useMaterialProgress,
  useUpdateMaterialProgress
} from "@/features/learningProgress/hooks/useLearningProgress.js";
import { updateMaterialProgressOnExit } from "@/features/learningProgress/api/learningProgress.api.js";
import { useDraftNavigationStore } from "@/stores/draftNavigation.store.js";

export function StudyResource({
  organizationId,
  courseId,
  materialId,
  registerFlush
}) {
  const material = useCourseMaterial({ organizationId, courseId, materialId });
  const progress = useMaterialProgress({
    organizationId,
    courseId,
    materialId
  });
  const access = useCourseMaterialAccess(organizationId, courseId);
  const update = useUpdateMaterialProgress();
  const [url, setUrl] = useState("");
  const [mediaError, setMediaError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [opening, setOpening] = useState(false);
  const playback = useRef(null);
  const lastSent = useRef(0);
  const pending = useRef(null);
  const [lastSaved, setLastSaved] = useState(null);
  const video = useRef(null);
  const currentProgress = progress.data;
  const retainingSavedProgress = Boolean(
    progress.data &&
    progress.isError &&
    (!progress.error?.status || progress.error.status >= 500)
  );
  const complete = currentProgress?.status === "completed";
  async function open() {
    setOpening(true);
    setMediaError("");
    try {
      const result = await access.mutateAsync(materialId);
      if (new URL(result.access.url).protocol !== "https:")
        throw new Error("A secure resource URL is required.");
      if (progress.data?.status === "not_started")
        playback.current = await update.mutateAsync({
          organizationId,
          courseId,
          materialId,
          status: "in_progress"
        });
      setUrl(result.access.url);
    } catch (error) {
      setMediaError(error.message);
    } finally {
      setOpening(false);
    }
  }
  const heartbeat = useCallback(
    async (force = false) => {
      if (pending.current) {
        if (!force) return;
        await pending.current;
      }
      if (
        !video.current ||
        complete ||
        video.current.seeking ||
        (!force && video.current.paused)
      )
        return;
      if (!force && Date.now() - lastSent.current < 10000) return;
      const saved = playback.current ?? progress.data;
      lastSent.current = Date.now();
      try {
        const request = update.mutateAsync({
          organizationId,
          courseId,
          materialId,
          status: "in_progress",
          positionSeconds: video.current.currentTime,
          playbackRevision: saved?.playbackRevision ?? 0
        });
        pending.current = request;
        playback.current = await request;
        setLastSaved(new Date());
        setSaveError("");
      } catch (error) {
        setSaveError(error.message);
        await progress.refetch();
        playback.current = null;
        throw error;
      } finally {
        pending.current = null;
      }
    },
    [complete, progress, update, organizationId, courseId, materialId]
  );
  useEffect(() => {
    if (material.data?.materialType !== "video") return;
    const save = async () => {
      video.current?.pause();
      await heartbeat(true);
    };
    const unregister = registerFlush?.(save);
    useDraftNavigationStore.getState().setStudyFlush(save);
    return () => {
      unregister?.();
      if (useDraftNavigationStore.getState().flushStudy === save)
        useDraftNavigationStore.getState().setStudyFlush(null);
    };
  }, [registerFlush, heartbeat, material.data?.materialType]);
  useEffect(() => {
    const hide = () => {
      if (document.visibilityState === "hidden")
        heartbeat(true).catch(() => {});
    };
    const exit = () => {
      const element = video.current;
      if (!element || complete || pending.current || element.seeking) return;
      const saved = playback.current ?? progress.data;
      updateMaterialProgressOnExit({
        organizationId,
        courseId,
        materialId,
        status: "in_progress",
        positionSeconds: element.currentTime,
        playbackRevision: saved?.playbackRevision ?? 0
      });
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", exit);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", exit);
    };
  }, [
    heartbeat,
    complete,
    organizationId,
    courseId,
    materialId,
    progress.data
  ]);
  return (
    <QueryState
      query={material}
      label="Loading lesson resource…"
      variant="studyResource"
    >
      <QueryState
        query={
          retainingSavedProgress ? { ...progress, isError: false } : progress
        }
        label="Loading saved progress…"
        variant="studyProgressRestore"
      >
        <Card className="border-border/80 min-w-0 space-y-5 rounded-2xl shadow-sm">
          {retainingSavedProgress && (
            <div className="space-y-2">
              <p role="alert" className="text-destructive text-sm">
                Progress could not be refreshed. Your player and last saved
                checkpoint are kept while you reconnect.
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => progress.refetch()}
              >
                Reload saved progress
              </Button>
            </div>
          )}
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-muted-foreground text-xs tracking-wide uppercase">
                {material.data?.materialType}
              </p>
              <h3 className="mt-1 font-semibold">{material.data?.title}</h3>
            </div>
            <Badge tone={complete ? "success" : "neutral"}>
              {complete
                ? "Completed"
                : (currentProgress?.status ?? "not_started").replaceAll(
                    "_",
                    " "
                  )}
            </Badge>
          </div>
          {url ? (
            material.data?.materialType === "video" ? (
              <VideoPlayer
                mediaRef={video}
                title={material.data.title}
                mimeType={material.data.file?.mimeType}
                src={url}
                onLoadedMetadata={() => {
                  if (video.current)
                    video.current.currentTime = Math.min(
                      currentProgress?.positionSeconds ?? 0,
                      video.current.duration || 0
                    );
                }}
                onPlay={() => heartbeat(true).catch(() => {})}
                onTimeUpdate={() => heartbeat().catch(() => {})}
                onPause={() => heartbeat(true).catch(() => {})}
                onEnded={() => heartbeat(true).catch(() => {})}
                onError={() => {
                  video.current?.pause();
                  setMediaError(
                    "Playback failed or access expired. Reopen the resource to get a fresh access link."
                  );
                }}
              />
            ) : material.data?.materialType === "pdf" ? (
              <iframe
                src={url}
                title={material.data.title}
                sandbox="allow-same-origin"
                referrerPolicy="no-referrer"
                className="border-border bg-background h-[min(78dvh,52rem)] min-h-80 w-full rounded-xl border sm:h-[80dvh]"
              />
            ) : (
              <div className="bg-muted/30 rounded-lg p-8 text-center">
                <BookOpen className="text-primary mx-auto" aria-hidden="true" />
                <p className="mt-3 text-sm">
                  Open the authorized file in a compatible document or
                  presentation viewer.
                </p>
              </div>
            )
          ) : (
            <div className="bg-muted/30 border-border flex min-h-64 flex-col items-center justify-center rounded-lg border border-dashed p-6 text-center">
              <PlayCircle
                className="text-primary"
                size={36}
                aria-hidden="true"
              />
              <h3 className="mt-4 font-semibold">Ready when you are</h3>
              <p className="text-muted-foreground mt-2 max-w-md text-sm">
                Open this protected resource to begin. Your learning progress is
                saved to your account.
              </p>
            </div>
          )}
          {material.data?.description && (
            <p className="text-muted-foreground text-sm whitespace-pre-wrap">
              {material.data.description}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              variant={url ? "outline" : "primary"}
              loading={opening}
              onClick={open}
            >
              {url ? "Refresh resource access" : "Open resource"}
            </Button>
            {url && (
              <Button asChild variant="outline">
                <a href={url} target="_blank" rel="noreferrer">
                  Open file
                </a>
              </Button>
            )}
            {url && !complete && material.data?.materialType !== "video" && (
              <Button
                loading={update.isPending}
                onClick={async () => {
                  try {
                    playback.current = await update.mutateAsync({
                      organizationId,
                      courseId,
                      materialId,
                      status: "completed"
                    });
                  } catch (error) {
                    setMediaError(error.message);
                  }
                }}
              >
                I have studied this resource
              </Button>
            )}
          </div>
          {material.data?.materialType === "video" && (
            <div className="space-y-2">
              <p role="status" className="text-muted-foreground text-xs">
                {update.isPending
                  ? "Saving playback…"
                  : lastSaved
                    ? `Playback saved at ${lastSaved.toLocaleTimeString()}`
                    : "Your saved position will be restored when playback opens."}
              </p>
              <p className="text-muted-foreground text-xs">
                Videos complete after at least 90% verified playback activity.
                Your last playback position is saved automatically.
                {!material.data?.file?.durationSeconds &&
                  " This video needs verified duration metadata from your trainer before completion can be recorded."}
              </p>
            </div>
          )}
          {mediaError && (
            <p role="alert" className="text-destructive text-sm">
              {mediaError}
            </p>
          )}
          {saveError && (
            <div className="space-y-2">
              <p role="alert" className="text-destructive text-sm">
                {saveError}
              </p>
              <Button
                size="sm"
                variant="outline"
                loading={update.isPending}
                onClick={() => heartbeat(true).catch(() => {})}
              >
                Retry saving progress
              </Button>
            </div>
          )}
        </Card>
      </QueryState>
    </QueryState>
  );
}
