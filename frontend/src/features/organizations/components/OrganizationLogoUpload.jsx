import { useEffect, useRef, useState } from "react";
import { uploadOrganizationLogo } from "@/features/organizations/api/organizationLogo.api.js";

const LOGO_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_LOGO_SIZE = 5 * 1024 * 1024;

function getFileError(file) {
  if (
    !LOGO_MIME_TYPES.has(file.type) ||
    !/\.(jpe?g|png|webp)$/i.test(file.name)
  ) {
    return "Choose a JPEG, PNG, or WebP image.";
  }

  if (file.size <= 0 || file.size > MAX_LOGO_SIZE) {
    return "The organization logo must be no larger than 5 MB.";
  }

  return "";
}

export function OrganizationLogoUpload({
  onLogoChange,
  onUploadStateChange,
  error,
  disabled = false
}) {
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState("idle");
  const [uploadError, setUploadError] = useState("");
  const previewRef = useRef(null);

  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    },
    []
  );

  function replacePreview(nextFile) {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    const nextUrl = URL.createObjectURL(nextFile);
    previewRef.current = nextUrl;
    setPreviewUrl(nextUrl);
  }

  async function handleFileChange(event) {
    const nextFile = event.target.files?.[0];
    event.target.value = "";
    if (!nextFile) return;

    const validationError = getFileError(nextFile);
    if (validationError) {
      setUploadError(validationError);
      return;
    }

    setFile(nextFile);
    replacePreview(nextFile);
    setUploadError("");
    setProgress(0);
    setStatus("uploading");
    onLogoChange(null);
    onUploadStateChange?.(true);

    try {
      const uploaded = await uploadOrganizationLogo(nextFile, {
        onProgress: (value) =>
          setProgress(
            Math.round(
              typeof value === "number"
                ? value
                : (value.percent ?? value.percentage ?? 0)
            )
          )
      });

      onLogoChange({
        intentId: uploaded.intentId,
        publicId: uploaded.publicId,
        resourceType: uploaded.resourceType,
        originalName: uploaded.originalName,
        mimeType: uploaded.mimeType,
        size: uploaded.size
      });
      setStatus("uploaded");
      setProgress(100);
    } catch (uploadFailure) {
      setStatus("failed");
      setUploadError(
        uploadFailure?.message ||
          "The logo could not be uploaded. Choose the image again to retry."
      );
    } finally {
      onUploadStateChange?.(false);
    }
  }

  return (
    <div className="space-y-2">
      <label
        htmlFor="organization-logo"
        className="text-foreground block text-sm font-medium"
      >
        Organization logo
        <span className="text-destructive ml-1" aria-hidden="true">
          *
        </span>
      </label>
      <p id="organization-logo-hint" className="text-muted-foreground text-xs">
        Upload a JPEG, PNG, or WebP image up to 5 MB. Choose another file to
        replace it before submitting.
      </p>
      <input
        id="organization-logo"
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        disabled={disabled}
        onChange={handleFileChange}
        aria-required="true"
        aria-invalid={Boolean(error || uploadError)}
        aria-describedby={
          error || uploadError
            ? "organization-logo-error organization-logo-hint"
            : "organization-logo-hint"
        }
        className="border-input bg-background focus-visible:ring-ring block min-h-11 w-full min-w-0 rounded-xl border p-3 text-sm outline-none focus-visible:ring-2 disabled:opacity-60"
      />
      {file ? (
        <div className="border-border bg-muted/20 flex items-center gap-3 rounded-xl border p-3">
          <img
            src={previewUrl}
            alt="Organization logo preview"
            className="bg-background size-14 shrink-0 rounded-lg border object-contain p-1"
          />
          <div className="min-w-0">
            <p className="text-sm font-medium break-all">{file.name}</p>
            <p className="text-muted-foreground mt-1 text-xs" role="status">
              {status === "uploaded"
                ? "Logo uploaded and ready"
                : status === "failed"
                  ? "Logo upload failed"
                  : `Uploading logo… ${progress}%`}
            </p>
          </div>
        </div>
      ) : null}
      {error || uploadError ? (
        <p
          id="organization-logo-error"
          className="text-destructive text-xs leading-5"
          role="alert"
        >
          {error || uploadError}
        </p>
      ) : null}
    </div>
  );
}
