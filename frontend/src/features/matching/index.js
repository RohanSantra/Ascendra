/**
 * Public exports for the trainer matching feature.
 *
 * Keep route components, API functions and query hooks accessible
 * without exposing consumers to internal implementation details.
 */

export {
  executeTrainerMatching,
  getMatchingHistory,
  getMatchingRunDetails
} from "./api/matching.api.js";

export {
  getActiveMatchingConfig,
  getMatchingConfigVersions,
  createInitialMatchingConfig,
  createMatchingConfigVersion,
  activateMatchingConfigVersion
} from "./api/matchingConfig.api.js";

export {
  matchingConfigPayloadSchema,
  createInitialMatchingConfigSchema,
  createMatchingConfigVersionSchema,
  matchingConfigVersionsQuerySchema,
  activateMatchingConfigVersionSchema
} from "./schemas/matchingConfig.schema.js";

export {
  executeTrainerMatchingSchema,
  matchingHistoryQuerySchema,
  matchingRunDetailsSchema
} from "./schemas/matching.schema.js";

export {
  matchingKeys,
  useMatchingHistory,
  useMatchingRunDetails,
  useExecuteTrainerMatching,
  useActiveMatchingConfig,
  useMatchingConfigVersions,
  useCreateInitialMatchingConfig,
  useCreateMatchingConfigVersion,
  useActivateMatchingConfigVersion
} from "./hooks/useMatching.js";

export { MatchingPage } from "./pages/MatchingPage.jsx";
export { MatchingHistoryPage } from "./pages/MatchingHistoryPage.jsx";
export { MatchingConfigurationPage } from "./pages/MatchingConfigurationPage.jsx";
