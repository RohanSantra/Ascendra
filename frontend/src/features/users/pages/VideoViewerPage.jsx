import { Link, Navigate, useParams } from "react-router";
import { VideoPlayer } from "@/components/shared/VideoPlayer.jsx";
import { QueryState } from "@/components/shared/QueryState.jsx";
import { PageHeader } from "@/components/shared/PageHeader.jsx";
import { PanelDisclosure } from "@/components/shared/PanelDisclosure.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { FileDetails } from "../components/FileDetails.jsx";
import {
  isVideoFile,
  usePrivateFileAccess
} from "../hooks/usePrivateFileAccess.js";

/** Dedicated video viewing with the same private access checks as course documents. */
export function VideoViewerPage() {
  const { videoId } = useParams();
  const { query, courseId, role, params, invalidContext, needsOrganization } =
    usePrivateFileAccess(videoId);
  const file = query.data;
  if (file && !isVideoFile(file))
    return (
      <Navigate
        replace
        to={`/workspace/documents/${videoId}?${params.toString()}`}
      />
    );
  return (
    <div className="mx-auto w-full max-w-screen-2xl min-w-0 space-y-8 pb-10">
      <PageHeader
        eyebrow="Video player"
        title={file?.title || "Video"}
        description="Watch a private training video from your current workspace."
        actions={
          file ? (
            <div className="flex max-w-full flex-wrap gap-2">
              <FileDetails file={file} />
              <Button
                variant="outline"
                size="sm"
                disabled={query.isFetching}
                onClick={() => query.refetch()}
              >
                {query.isFetching ? "Refreshing..." : "Refresh access"}
              </Button>
            </div>
          ) : null
        }
      />
      {invalidContext ? (
        <Card>
          <p role="alert">
            This video link is invalid. Open the material again from its course.
          </p>
        </Card>
      ) : needsOrganization ? (
        <Card>
          <p>Select the organisation that owns this video to watch it.</p>
        </Card>
      ) : (
        <QueryState
          query={query}
          label="Loading video player"
          variant="videoPlayer"
        >
          {file && (
            <>
              <VideoPlayer
                key={videoId}
                src={file.url}
                title={file.title || "Video"}
                mimeType={file.mimeType}
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                {file.description && (
                  <PanelDisclosure title="About this video">
                    <p className="text-muted-foreground text-sm whitespace-pre-wrap">
                      {file.description}
                    </p>
                  </PanelDisclosure>
                )}
                {courseId && role === "trainee" && (
                  <div className="text-sm">
                    <Link
                      className="text-primary hover:underline"
                      to={`/workspace/study/${courseId}?resource=${videoId}`}
                    >
                      Continue in course
                    </Link>
                    <p className="text-muted-foreground mt-1 text-xs">
                      Watch in your lesson to save learning progress.
                    </p>
                  </div>
                )}
              </div>
            </>
          )}
        </QueryState>
      )}
    </div>
  );
}
