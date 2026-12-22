/**
 * Normalised API error.
 *
 * Provides a consistent error shape for API consumers, regardless of
 * whether the failure originated from the backend, network or client.
 */
export class ApiError extends Error {
  constructor({
    message = "Something went wrong.",
    status = 0,
    code = "UNKNOWN_ERROR",
    details = null,
    requestId = null,
    cause
  } = {}) {
    super(message, { cause });

    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }
}

/**
 * Converts Axios and unknown errors into ApiError instances.
 *
 * @param {unknown} error Original error.
 * @returns {ApiError} Normalised error.
 */
export function normalizeApiError(error) {
  if (error instanceof ApiError) {
    return error;
  }

  const response = error?.response;
  const payload = response?.data;
  const backendError = payload?.error;

  const status = response?.status ?? payload?.statusCode ?? 0;

  let message = "An unexpected error occurred.";

  if (typeof payload?.message === "string" && payload.message.length > 0) {
    message = payload.message;
  } else if (error?.code === "ECONNABORTED") {
    message = "The request timed out. Please try again.";
  } else if (error?.code === "ERR_CANCELED") {
    message = "The request was cancelled.";
  } else if (error?.message === "Network Error") {
    message = "Unable to reach the server. Check your connection.";
  } else if (response) {
    message = "The request could not be completed.";
  }

  return new ApiError({
    message,
    status,
    code: backendError?.code || "REQUEST_FAILED",
    details: backendError?.details ?? null,
    requestId: payload?.requestId ?? null,
    cause: error
  });
}

/** Turns a load failure into one actionable message without exposing raw diagnostics. */
export function getRequestErrorMessage(error) {
  const status = error?.response?.status ?? error?.status;
  const code = error?.cause?.code ?? error?.code;
  if (
    code === "ECONNABORTED" ||
    code === "ETIMEDOUT" ||
    [408, 504].includes(status)
  )
    return "This took longer than expected. Give it another try.";
  if (
    code === "ERR_NETWORK" ||
    (error?.cause ?? error)?.message === "Network Error"
  )
    return "We couldn’t connect. Check your internet connection and try again.";
  if (status === 401)
    return "Your session may have expired. Sign in again to continue.";
  if (status === 403) {
    const message =
      error?.response?.data?.message ??
      error?.message;
    return typeof message === "string" &&
      message.trim() &&
      message.length <= 240
      ? message.trim()
      : "You don’t have access to this information. Try switching workspaces or contact your administrator.";
  }
  if (status === 404) return "This information may have been moved or removed.";
  if (status === 429)
    return "Too many requests at once. Wait a moment, then try again.";
  if (status >= 500)
    return "This information is temporarily unavailable. Try again in a moment.";
  return "The information didn’t load. Please try again.";
}
