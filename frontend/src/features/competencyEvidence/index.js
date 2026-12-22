/**
 * Public exports for the competency evidence feature.
 *
 * Keep feature consumers independent from internal folder organization.
 */

export {
  createEvidence,
  deleteMyEvidence,
  getMyEvidence,
  getMyEvidenceById
} from "./api/evidence.api.js";

export {
  approveEvidence,
  getPendingEvidence,
  getPendingEvidenceById,
  rejectEvidence
} from "./api/evidenceVerification.api.js";

export {
  evidenceKeys,
  useMyEvidence,
  useMyEvidenceDetail,
  useCreateEvidence,
  useDeleteMyEvidence,
  usePendingEvidence,
  usePendingEvidenceDetail,
  useApproveEvidence,
  useRejectEvidence
} from "./hooks/useEvidence.js";

export {
  evidenceTypes,
  evidenceTypeLabels,
  createEvidenceSchema,
  evidenceIdSchema,
  evidenceListQuerySchema,
  pendingEvidenceQuerySchema,
  evidenceResponseSchema,
  evidenceReviewResponseSchema,
  evidencePaginationSchema,
  evidenceListResultSchema,
  pendingEvidenceListResultSchema,
  rejectEvidenceSchema,
  cleanEvidenceDetails
} from "./schemas/evidence.schema.js";

export { MyEvidencePage } from "./pages/MyEvidencePage.jsx";
export { EvidenceVerificationPage } from "./pages/EvidenceVerificationPage.jsx";
