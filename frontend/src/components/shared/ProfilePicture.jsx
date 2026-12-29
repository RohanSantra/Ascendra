import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/stores/auth.store.js";
import { apiClient } from "@/lib/api/apiClient.js";
import {
  removeProfileImage,
  uploadProfileImage
} from "@/features/users/api/professionalDocuments.api.js";
import { Button } from "@/components/ui/Button.jsx";
import { ConfirmDialog } from "./ConfirmDialog.jsx";
import {
  Camera,
  CircleAlert,
  ImagePlus,
  Trash2
} from "@/components/ui/icons.jsx";
import { cn } from "@/lib/utils/cn.js";

export function ProfileAvatar({
  className,
  previewUrl,
  isUploading,
  progress
}) {
  const [failedUrl, setFailedUrl] = useState(null);
  const user = useAuthStore((state) => state.user);
  const userId = user?.id || user?._id;
  const query = useQuery({
    queryKey: ["profile-image", userId],
    enabled: Boolean(userId),
    queryFn: async () =>
      (await apiClient.get("/users/me/professional-profile/profile-image")).data
        .data,
    staleTime: 240000,
    refetchInterval: 240000,
    retry: false
  });
  const initials =
    [user?.firstName, user?.lastName]
      .filter(Boolean)
      .map((part) => part[0])
      .join("") || "U";
  const url = previewUrl || query.data?.url;
  const circumference = 2 * Math.PI * 10;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative grid aspect-square size-9 shrink-0 place-items-center rounded-full",
        className
      )}
    >
      <span className="border-primary/15 bg-primary/10 text-primary absolute inset-[3px] grid place-items-center overflow-hidden rounded-full border text-xs font-semibold">
        {url && url !== failedUrl ? (
          <img
            key={url}
            src={url}
            alt=""
            className="size-full object-cover"
            onError={() => setFailedUrl(url)}
          />
        ) : (
          initials
        )}
      </span>
      {isUploading && (
        <svg
          viewBox="0 0 24 24"
          className="absolute inset-0 size-full -rotate-90"
          aria-hidden="true"
        >
          <circle
            cx="12"
            cy="12"
            r="10"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            className="text-primary/20"
          />
          <circle
            cx="12"
            cy="12"
            r="10"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            className={cn(
              "text-primary transition-[stroke-dashoffset] motion-reduce:transition-none",
              progress == null &&
                "animate-[spin_1.4s_linear_infinite] motion-reduce:animate-none"
            )}
            strokeDasharray={progress == null ? "12 50" : circumference}
            strokeDashoffset={
              progress == null ? 0 : circumference * (1 - progress / 100)
            }
          />
        </svg>
      )}
      {!isUploading && previewUrl && (
        <span className="border-background bg-primary text-primary-foreground absolute right-0 bottom-0 grid size-5 place-items-center rounded-full border-2">
          <Camera size={10} aria-hidden="true" />
        </span>
      )}
    </span>
  );
}

export function ProfilePictureSettings() {
  const client = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const userId = user?.id || user?._id;
  const imageQuery = useQuery({
    queryKey: ["profile-image", userId],
    enabled: Boolean(userId),
    queryFn: async () =>
      (await apiClient.get("/users/me/professional-profile/profile-image")).data
        .data,
    staleTime: 240000,
    retry: false
  });
  const inputRef = useRef(null);
  const controllerRef = useRef(null);
  const [candidate, setCandidate] = useState(null);
  const [uploadState, setUploadState] = useState({
    status: "idle",
    progress: null,
    error: ""
  });
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [removePending, setRemovePending] = useState(false);

  const file = candidate?.file ?? null;
  const previewUrl = candidate?.previewUrl ?? null;
  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl]
  );

  useEffect(() => () => controllerRef.current?.abort(), []);

  const busy = ["uploading", "confirming"].includes(uploadState.status);

  function chooseFile(nextFile) {
    setCandidate(
      nextFile
        ? { file: nextFile, previewUrl: URL.createObjectURL(nextFile) }
        : null
    );
  }

  async function startUpload() {
    if (!file || busy) return;
    const controller = new AbortController();
    controllerRef.current = controller;
    setUploadState({ status: "uploading", progress: null, error: "" });
    try {
      await uploadProfileImage(file, {
        signal: controller.signal,
        onProgress: (value) => {
          const phase =
            value?.phase === "confirming" ? "confirming" : "uploading";
          const percent = typeof value === "number" ? value : value?.percent;
          setUploadState((current) => ({
            ...current,
            status: phase,
            progress: Number.isFinite(percent)
              ? Math.max(0, Math.min(100, Math.round(percent)))
              : current.progress
          }));
        }
      });
      chooseFile(null);
      setUploadState({ status: "success", progress: 100, error: "" });
      await Promise.all([
        client.invalidateQueries({ queryKey: ["profile-image"] }),
        client.invalidateQueries({ queryKey: ["users", "current"] })
      ]);
    } catch (error) {
      chooseFile(null);
      const cancelled =
        error?.name === "AbortError" || error?.code === "ERR_CANCELED";
      setUploadState({
        status: cancelled ? "cancelled" : "failed",
        progress: null,
        error: cancelled
          ? "Upload cancelled. Your previous picture is unchanged."
          : error?.message ||
            "The profile picture could not be uploaded. Your previous picture is unchanged."
      });
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
    }
  }

  async function removeImage() {
    setRemovePending(true);
    setUploadState({ status: "idle", progress: null, error: "" });
    try {
      await removeProfileImage();
      await Promise.all([
        client.invalidateQueries({ queryKey: ["profile-image"] }),
        client.invalidateQueries({ queryKey: ["users", "current"] })
      ]);
      setConfirmRemove(false);
      setUploadState({ status: "removed", progress: null, error: "" });
    } catch (error) {
      setUploadState({
        status: "failed",
        progress: null,
        error: error?.message || "The profile picture could not be removed."
      });
    } finally {
      setRemovePending(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start gap-4">
        <ProfileAvatar
          className="size-20 text-xl"
          previewUrl={previewUrl}
          isUploading={busy}
          progress={uploadState.progress}
        />
        <div className="min-w-0 flex-1 space-y-2">
          <h2 className="font-semibold">Profile picture</h2>
          <p className="text-muted-foreground text-sm">
            JPG, PNG or WebP, up to 5 MB.
          </p>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
            aria-label="Choose a profile picture"
            className="sr-only"
            disabled={busy}
            onChange={(event) => {
              const next = event.target.files?.[0] ?? null;
              event.target.value = "";
              if (!next) return;
              if (
                !next.type.match(/^image\/(jpeg|png|webp)$/) ||
                next.size < 1 ||
                next.size > 5 * 1024 * 1024
              ) {
                chooseFile(null);
                setUploadState({
                  status: "failed",
                  progress: null,
                  error: "Choose a non-empty JPG, PNG or WebP image up to 5 MB."
                });
                return;
              }
              chooseFile(next);
              setUploadState({ status: "selected", progress: null, error: "" });
            }}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
            >
              <ImagePlus size={15} aria-hidden="true" />
              {file ? "Choose another image" : "Choose image"}
            </Button>
            {file && !busy && (
              <>
                <Button type="button" onClick={startUpload}>
                  Upload and replace
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    chooseFile(null);
                    setUploadState({
                      status: "idle",
                      progress: null,
                      error: ""
                    });
                  }}
                >
                  Cancel selection
                </Button>
              </>
            )}
            {busy && uploadState.status === "uploading" && (
              <Button
                type="button"
                variant="outline"
                onClick={() => controllerRef.current?.abort()}
              >
                Cancel upload
              </Button>
            )}
            {!busy && !file && imageQuery.data?.url && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => setConfirmRemove(true)}
              >
                <Trash2 size={14} aria-hidden="true" />
                Remove picture
              </Button>
            )}
          </div>
          {file && (
            <p className="text-muted-foreground text-xs break-all">
              Preview: {file.name}
            </p>
          )}
          {uploadState.status === "uploading" && (
            <p
              role="status"
              aria-live="polite"
              className="text-muted-foreground text-xs"
            >
              {uploadState.progress == null
                ? "Preparing secure upload…"
                : `Uploading… ${uploadState.progress}%`}
            </p>
          )}
          {uploadState.status === "confirming" && (
            <p
              role="status"
              aria-live="polite"
              className="text-muted-foreground text-xs"
            >
              Saving your new picture…
            </p>
          )}
          {["success", "removed"].includes(uploadState.status) && (
            <p role="status" className="text-success text-xs">
              {uploadState.status === "success"
                ? "Profile picture updated."
                : "Profile picture removed."}
            </p>
          )}
          {uploadState.error && (
            <p
              role="alert"
              className="text-destructive flex items-start gap-1.5 text-xs"
            >
              <CircleAlert
                size={14}
                className="mt-0.5 shrink-0"
                aria-hidden="true"
              />
              {uploadState.error}
            </p>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={confirmRemove}
        onOpenChange={setConfirmRemove}
        title="Remove profile picture?"
        description="Your account will use its initials until you upload another picture."
        confirmLabel="Remove picture"
        destructive
        pending={removePending}
        onConfirm={removeImage}
      />
    </div>
  );
}
