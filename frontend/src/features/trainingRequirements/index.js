/**
 * Public API for the training requirements feature.
 *
 * Consumers should import through this file rather than depending
 * on internal implementation paths wherever practical.
 */

export {
  getTrainingRequirements,
  getTrainingRequirement,
  createTrainingRequirement,
  updateTrainingRequirement,
  archiveTrainingRequirement
} from "./api/trainingRequirements.api.js";

export {
  trainingRequirementKeys,
  useTrainingRequirements,
  useTrainingRequirement,
  useCreateTrainingRequirement,
  useUpdateTrainingRequirement,
  useArchiveTrainingRequirement
} from "./hooks/useTrainingRequirements.js";

export {
  requirementStatuses,
  requirementStatusLabels,
  createTrainingRequirementSchema,
  updateTrainingRequirementSchema,
  trainingRequirementIdSchema,
  trainingRequirementsQuerySchema,
  normalizeRequirementPayload,
  createEmptyRequirement,
  toRequirementFormValues
} from "./schemas/trainingRequirement.schema.js";

export { TrainingRequirementForm } from "./components/TrainingRequirementForm.jsx";
export { TrainingRequirementsPage } from "./pages/TrainingRequirementsPage.jsx";
