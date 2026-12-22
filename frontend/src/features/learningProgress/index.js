export {
  LEARNING_PROGRESS_STATUSES,
  LEARNING_PROGRESS_UPDATE_STATUSES,
  LEARNING_PROGRESS_SORT_FIELDS,
  materialLearningProgressParamsSchema,
  courseLearningProgressParamsSchema,
  updateLearningProgressSchema,
  learningProgressFiltersSchema
} from "./schemas/learningProgress.schema.js";

export {
  getMaterialProgress,
  updateMaterialProgress,
  getCourseLearningProgressSummary,
  getCourseLearningProgress
} from "./api/learningProgress.api.js";

export {
  learningProgressKeys,
  useMaterialProgress,
  useCourseLearningProgressSummary,
  useCourseLearningProgress,
  useUpdateMaterialProgress
} from "./hooks/useLearningProgress.js";

export { CourseProgressSummary } from "./components/CourseProgressSummary.jsx";

export { MaterialProgressControl } from "./components/MaterialProgressControl.jsx";

export { CourseLearningProgressRecords } from "./components/CourseLearningProgressRecords.jsx";

export { LearningProgressPage } from "./pages/LearningProgressPage.jsx";
