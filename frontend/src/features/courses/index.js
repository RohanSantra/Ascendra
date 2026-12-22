export {
  getCourses,
  getCourse,
  createCourse,
  updateCourse,
  updateCourseStatus
} from "./api/courses.api.js";

export {
  courseKeys,
  useCourses,
  useCourse,
  useCreateCourse,
  useUpdateCourse,
  useUpdateCourseStatus
} from "./hooks/useCourses.js";

export {
  courseStatuses,
  courseStatusLabels,
  COURSE_SORT_FIELDS,
  createCourseSchema,
  updateCourseSchema,
  updateCourseStatusSchema,
  courseListFiltersSchema,
  courseIdParamsSchema
} from "./schemas/course.schema.js";

export { CoursesPage } from "./pages/CoursesPage.jsx";
