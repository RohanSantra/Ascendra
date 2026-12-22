/** Derives curriculum totals from the actual published hierarchy. */
export function curriculumTotals(sections = []) {
  const modules = sections.flatMap((section) => section.modules ?? []);
  const lessons = modules.flatMap((unit) => unit.lessons ?? []);
  return {
    sections: sections.length,
    modules: modules.length,
    lessons: lessons.length,
    required: lessons.filter((lesson) => lesson.required !== false).length
  };
}

/** Adds display positions without exposing or depending on private curriculum identifiers. */
export function outlineWithPositions(sections) {
  let ordinal = 0;
  return sections.map((section, sectionIndex) => ({
    ...section,
    sectionIndex,
    modules: (section.modules ?? []).map((unit, moduleIndex) => ({
      ...unit,
      moduleIndex,
      lessons: (unit.lessons ?? []).map((lesson, lessonIndex) => ({
        ...lesson,
        key: `${sectionIndex}-${moduleIndex}-${lessonIndex}`,
        position: `${sectionIndex + 1}.${moduleIndex + 1}.${lessonIndex + 1}`,
        ordinal: ++ordinal,
        sectionTitle: section.title,
        moduleTitle: unit.title
      }))
    }))
  }));
}
