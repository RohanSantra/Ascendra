import { createDirectUploadTask } from "@/lib/api/directUpload.js";
import { apiClient } from "@/lib/api/apiClient.js";
import {
  createEvidenceSchema,
  evidenceIdSchema,
  evidenceListQuerySchema,
  evidenceListResultSchema,
  evidenceResponseSchema
} from "@/features/competencyEvidence/schemas/evidence.schema.js";

function readEvidence(value, message) {
  const result = evidenceResponseSchema.safeParse(value);

  if (!result.success) {
    throw new Error(message);
  }

  return result.data;
}

/**
 * Retrieves the authenticated trainer's evidence records.
 *
 * The backend scopes the query to the authenticated user and selected
 * organization; the client cannot request another trainer's records.
 */
export async function getMyEvidence({
  organizationId,
  page = 1,
  limit = 20,
  type,
  verificationStatus = "all",
  search = ""
}) {
  const query = evidenceListQuerySchema.parse({
    page,
    limit,
    type,
    verificationStatus,
    search: search || undefined
  });
  const response = await apiClient.get("/evidence", {
    organizationId,
    params: query
  });

  const result = evidenceListResultSchema.safeParse({
    items: response.data?.data,
    pagination: response.data?.meta?.pagination
  });

  if (!result.success) {
    throw new Error("The evidence list response was invalid.");
  }

  return result.data;
}

/**
 * Retrieves one evidence record belonging to the authenticated trainer.
 */
export async function getMyEvidenceById({ organizationId, evidenceId }) {
  const id = evidenceIdSchema.parse(evidenceId);
  const response = await apiClient.get(`/evidence/${id}`, {
    organizationId
  });

  return readEvidence(
    response.data?.data,
    "The evidence response was invalid."
  );
}

/**
 * Creates a structured evidence record.
 *
 * This endpoint does not upload files. Evidence file metadata is managed
 * separately through the authorized attachment endpoint.
 */
export async function createEvidence({ organizationId, ...payload }) {
  const request = createEvidenceSchema.parse(payload);
  const response = await apiClient.post("/evidence", request, {
    organizationId
  });

  return readEvidence(
    response.data?.data,
    "The evidence creation response was invalid."
  );
}

export async function updateMyEvidenceDraft({
  organizationId,
  evidenceId,
  ...payload
}) {
  const id = evidenceIdSchema.parse(evidenceId);
  const request = createEvidenceSchema.parse({
    ...payload,
    submissionStatus: "draft"
  });
  const response = await apiClient.put(`/evidence/${id}`, request, {
    organizationId
  });
  return readEvidence(
    response.data?.data,
    "The evidence draft response was invalid."
  );
}

export async function submitMyEvidenceDraft({ organizationId, evidenceId }) {
  const id = evidenceIdSchema.parse(evidenceId);
  const response = await apiClient.post(
    `/evidence/${id}/submit`,
    {},
    {
      organizationId
    }
  );
  return readEvidence(
    response.data?.data,
    "The submitted evidence response was invalid."
  );
}

export async function removeEvidenceAttachment({ organizationId, evidenceId }) {
  const id = evidenceIdSchema.parse(evidenceId);
  const response = await apiClient.delete(`/evidence/${id}/attachment`, {
    organizationId
  });
  return readEvidence(
    response.data?.data,
    "The evidence attachment response was invalid."
  );
}

/**
 * Soft-deletes an evidence record owned by the authenticated trainer.
 * The backend prevents deletion of verified evidence.
 */
export async function deleteMyEvidence({ organizationId, evidenceId }) {
  const id = evidenceIdSchema.parse(evidenceId);
  const response = await apiClient.delete(`/evidence/${id}`, {
    organizationId
  });

  return readEvidence(
    response.data?.data,
    "The deleted evidence response was invalid."
  );
}

/** Evidence bytes go directly to storage; the API independently verifies content before attaching them. */
export function createEvidenceAttachmentUploadTask({
  organizationId,
  evidenceId,
  file
}) {
  const id = evidenceIdSchema.parse(evidenceId);
  if (
    !file ||
    file.size > 10 * 1024 * 1024 ||
    file.size < 1 ||
    !/\.(pdf|png|jpe?g)$/i.test(file.name)
  )
    throw new Error("Choose a PDF, PNG or JPEG file up to 10 MB.");
  const task = createDirectUploadTask({
    file,
    organizationId,
    initiatePath: `/evidence/${id}/attachment/upload/initiate`,
    confirmPath: `/evidence/${id}/attachment/upload/confirm`
  });
  return {
    async run(options) {
      return readEvidence(
        await task.run(options),
        "The attachment response was invalid."
      );
    }
  };
}
export async function uploadEvidenceAttachment({
  organizationId,
  evidenceId,
  file,
  signal,
  onProgress
}) {
  return createEvidenceAttachmentUploadTask({
    organizationId,
    evidenceId,
    file
  }).run({ signal, onProgress });
}

export async function getEvidenceAttachmentAccess({
  organizationId,
  evidenceId
}) {
  const id = evidenceIdSchema.parse(evidenceId);
  const response = await apiClient.get(`/evidence/${id}/attachment/access`, {
    organizationId
  });
  const data = response.data?.data;
  let url;
  try {
    url = new URL(data?.url);
  } catch {
    throw new Error("The attachment access response was invalid.");
  }
  if (
    url.protocol !== "https:" ||
    !data?.expiresAt ||
    !Number.isFinite(Date.parse(data.expiresAt)) ||
    Date.parse(data.expiresAt) <= Date.now()
  )
    throw new Error(
      "The attachment link is invalid or expired. Request a new link."
    );
  return data;
}
