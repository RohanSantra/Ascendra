// src/features/courseMaterials/utils/cloudinaryUpload.js

/**
 * Direct-to-Cloudinary upload transport.
 *
 * Files up to 100 MB use one signed upload request. Larger files are sent in
 * sequential 20 MB chunks with one stable upload ID and byte ranges. The
 * backend remains responsible for verifying the final asset before creating
 * a course-material record; this module never receives or exposes the API
 * secret. Chunk retries stay within the active browser operation and are not
 * a claim of durable cross-session resumability.
 */
export const CLOUDINARY_UPLOAD_LIMITS = Object.freeze({
  SINGLE_UPLOAD_MAX_BYTES: 100 * 1024 * 1024,
  CHUNK_SIZE_BYTES: 20 * 1024 * 1024,
  MAX_RETRIES: 3,
  INITIAL_RETRY_DELAY_MS: 1_000,
  MAX_RETRY_DELAY_MS: 8_000
});

const RETRYABLE_STATUSES = new Set([408, 420, 425, 429, 500, 502, 503, 504]);

/** Creates one stable identifier for all chunks in a single upload. */
function createUploadId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();

  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);

  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    ""
  );
}

function abortError() {
  return new DOMException("Upload cancelled.", "AbortError");
}

/** Waits between retry attempts while remaining responsive to cancellation. */
function waitBeforeRetry(delayMs, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError());

    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, delayMs);

    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };

    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function parseResponse(xhr) {
  try {
    return JSON.parse(xhr.responseText || "{}");
  } catch {
    throw new Error("Cloudinary returned an unreadable response.");
  }
}

function makeHttpError(xhr, body) {
  const error = new Error(
    body?.error?.message ||
      `Cloudinary upload failed (${xhr.status || "network error"}).`
  );

  error.status = xhr.status;
  error.response = body;

  return error;
}

function isRetryableError(error) {
  return (
    !error?.name?.includes("Abort") &&
    (!error?.status || RETRYABLE_STATUSES.has(error.status))
  );
}

/**
 * Builds the signed multipart request.
 *
 * All values included here must match the parameters signed by the backend.
 * The Cloudinary API secret is never present in the browser.
 */
function createSignedFormData(file, upload, fileName) {
  const form = new FormData();

  form.append("asset_folder", upload.assetFolder);
  form.append("public_id", upload.publicId);
  form.append("timestamp", String(upload.timestamp));
  form.append("type", upload.deliveryType ?? "authenticated");
  form.append("overwrite", "false");
  form.append("unique_filename", "false");
  form.append("api_key", upload.apiKey);
  form.append("signature", upload.signature);
  form.append("file", file, fileName ?? file.name ?? "upload.bin");

  return form;
}

const UPLOAD_IDLE_TIMEOUT_MS = 120_000;

/** Sends one XHR request so upload progress and AbortSignal are supported. */
function sendCloudinaryRequest({
  url,
  formData,
  headers = {},
  signal,
  onUploadProgress
}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError());

    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    let idleTimer;
    let timedOut = false;
    const monitorActivity = () => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        timedOut = true;
        xhr.abort();
      }, UPLOAD_IDLE_TIMEOUT_MS);
    };

    xhr.open("POST", url, true);

    Object.entries(headers).forEach(([name, value]) =>
      xhr.setRequestHeader(name, value)
    );

    xhr.upload.addEventListener("progress", (event) => {
      monitorActivity();
      if (event.lengthComputable) {
        onUploadProgress?.(event.loaded, event.total);
      }
    });
    xhr.addEventListener("progress", monitorActivity);

    xhr.addEventListener("load", () => {
      let body;

      try {
        body = parseResponse(xhr);
      } catch (error) {
        reject(error);
        return;
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(body);
      } else {
        reject(makeHttpError(xhr, body));
      }
    });

    xhr.addEventListener(
      "error",
      () => reject(new Error("Network error while uploading to Cloudinary.")),
      { once: true }
    );

    xhr.addEventListener(
      "abort",
      () =>
        reject(
          timedOut
            ? new Error("Cloudinary stopped responding during upload.")
            : abortError()
        ),
      { once: true }
    );

    const cleanup = () => {
      clearTimeout(idleTimer);
      signal?.removeEventListener("abort", abort);
    };
    xhr.addEventListener("loadend", cleanup, { once: true });
    signal?.addEventListener("abort", abort, { once: true });

    try {
      monitorActivity();
      xhr.send(formData);
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
}

/**
 * Retries transient failures with bounded exponential backoff.
 * Cancellation and permanent HTTP errors are never retried.
 */
async function uploadRequestWithRetry({
  request,
  signal,
  onRetry,
  chunkIndex
}) {
  let attempt = 0;

  while (true) {
    if (signal?.aborted) throw abortError();

    try {
      return await request();
    } catch (error) {
      if (
        !isRetryableError(error) ||
        attempt >= CLOUDINARY_UPLOAD_LIMITS.MAX_RETRIES
      ) {
        throw error;
      }

      attempt += 1;

      const delayMs = Math.min(
        CLOUDINARY_UPLOAD_LIMITS.INITIAL_RETRY_DELAY_MS * 2 ** (attempt - 1),
        CLOUDINARY_UPLOAD_LIMITS.MAX_RETRY_DELAY_MS
      );

      onRetry?.({
        attempt,
        maxRetries: CLOUDINARY_UPLOAD_LIMITS.MAX_RETRIES,
        delayMs,
        error,
        chunkIndex
      });

      await waitBeforeRetry(delayMs, signal);
    }
  }
}

/** Reports aggregate bytes, percentage, average speed and estimated time left. */
function reportProgress({ loaded, total, startedAt, onProgress }) {
  const elapsedSeconds = Math.max(
    (performance.now() - startedAt) / 1000,
    0.001
  );

  const speed = loaded / elapsedSeconds;
  const remaining = Math.max(total - loaded, 0);

  onProgress?.({
    loaded,
    total,
    percent: Math.min((loaded / total) * 100, 100),
    speed,
    eta: speed > 0 ? remaining / speed : null
  });
}

/**
 * Uploads a File to its signed authenticated Cloudinary destination.
 *
 * Files larger than 100 MB use Cloudinary's chunked upload protocol:
 * - 20 MB chunks
 * - One X-Unique-Upload-Id for the complete file
 * - Content-Range for every chunk
 * - Final response must explicitly report done: true
 *
 * Chunk retries are limited to the current browser operation. This function
 * does not implement persistent upload sessions or cross-session resumption.
 */
export async function uploadFileToCloudinary({
  file,
  upload,
  signal,
  onProgress,
  onRetry
}) {
  if (!(file instanceof Blob)) {
    throw new TypeError("A browser File or Blob is required.");
  }

  if (file.size <= 0) {
    throw new Error("Empty files cannot be uploaded.");
  }

  if (
    !upload?.cloudName ||
    !upload?.resourceType ||
    !upload?.signature ||
    !upload?.publicId ||
    !upload?.assetFolder ||
    !Number.isFinite(upload?.timestamp) ||
    !upload?.apiKey
  ) {
    throw new Error("The signed upload configuration is incomplete.");
  }

  if (upload.maxFileSize && file.size > upload.maxFileSize) {
    throw new Error("This file exceeds the server's upload size limit.");
  }

  const url = `https://api.cloudinary.com/v1_1/${encodeURIComponent(
    upload.cloudName
  )}/${upload.resourceType}/upload`;

  const startedAt = performance.now();
  const signedForm = createSignedFormData(file, upload);

  // Small and medium files use a single multipart request.
  if (file.size <= CLOUDINARY_UPLOAD_LIMITS.SINGLE_UPLOAD_MAX_BYTES) {
    const result = await uploadRequestWithRetry({
      signal,
      onRetry,
      chunkIndex: 0,
      request: () =>
        sendCloudinaryRequest({
          url,
          formData: signedForm,
          signal,
          onUploadProgress: (loaded) =>
            reportProgress({
              loaded,
              total: file.size,
              startedAt,
              onProgress
            })
        })
    });

    reportProgress({
      loaded: file.size,
      total: file.size,
      startedAt,
      onProgress
    });

    return result;
  }

  // Large files use sequential chunks under one Cloudinary upload session.
  const uploadId = createUploadId();
  const chunkSize = CLOUDINARY_UPLOAD_LIMITS.CHUNK_SIZE_BYTES;
  let finalResult = null;

  for (
    let start = 0, chunkIndex = 0;
    start < file.size;
    start += chunkSize, chunkIndex += 1
  ) {
    if (signal?.aborted) throw abortError();

    const endExclusive = Math.min(start + chunkSize, file.size);
    const chunk = file.slice(start, endExclusive);
    const chunkForm = createSignedFormData(chunk, upload, file.name);

    const response = await uploadRequestWithRetry({
      signal,
      onRetry,
      chunkIndex,
      request: () =>
        sendCloudinaryRequest({
          url,
          formData: chunkForm,
          signal,
          headers: {
            "X-Unique-Upload-Id": uploadId,
            "Content-Range": `bytes ${start}-${endExclusive - 1}/${file.size}`
          },
          onUploadProgress: (loaded) =>
            reportProgress({
              loaded: start + loaded,
              total: file.size,
              startedAt,
              onProgress
            })
        })
    });

    if (endExclusive === file.size) {
      if (response.done !== true) {
        throw new Error(
          "Cloudinary did not confirm completion of the final upload chunk."
        );
      }

      finalResult = response;
    } else if (response.done === true) {
      throw new Error(
        "Cloudinary completed the upload before the final chunk was sent."
      );
    }
  }

  if (!finalResult) {
    throw new Error(
      "The Cloudinary upload did not produce a completed asset response."
    );
  }

  reportProgress({
    loaded: file.size,
    total: file.size,
    startedAt,
    onProgress
  });

  return finalResult;
}
