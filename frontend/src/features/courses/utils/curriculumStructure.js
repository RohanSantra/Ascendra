function collectionFor(sections, item) {
  if (item.kind === "section") return sections;
  const section = sections.find(
    (entry) =>
      entry.id === (item.kind === "module" ? item.parentId : item.sectionId)
  );
  if (!section) return null;
  if (item.kind === "module") return section.modules;
  return section.modules?.find((entry) => entry.id === item.parentId)?.lessons;
}

function lessonCount(sections) {
  return sections.reduce(
    (total, section) =>
      total +
      (section.modules ?? []).reduce(
        (count, module) => count + (module.lessons ?? []).length,
        0
      ),
    0
  );
}

/** Reorder by stable ID, including moving modules and lessons between parents. */
export function moveCurriculumItem(sections, source, target) {
  if (
    !source ||
    !target ||
    source.kind !== target.kind ||
    source.id === target.id
  )
    return sections;
  const next = structuredClone(sections);
  const from = collectionFor(next, source);
  const to = collectionFor(next, target);
  if (!from || !to) return sections;
  const index = from.findIndex((item) => item.id === source.id);
  if (index < 0) return sections;
  if (from !== to && to.length >= (source.kind === "lesson" ? 100 : 50)) {
    throw new Error(
      source.kind === "lesson"
        ? "A module can contain up to 100 lessons."
        : "A subject can contain up to 50 modules."
    );
  }
  const [item] = from.splice(index, 1);
  const destination = target.id
    ? to.findIndex((entry) => entry.id === target.id)
    : to.length;
  if (destination < 0) return sections;
  to.splice(
    destination + (target.id && target.position === "after" ? 1 : 0),
    0,
    item
  );
  return JSON.stringify(next) === JSON.stringify(sections) ? sections : next;
}

/** A duplicate always receives fresh IDs, including every nested child. */
export function duplicateCurriculumItem(sections, source) {
  const next = structuredClone(sections);
  const collection = collectionFor(next, source);
  const index = collection?.findIndex((item) => item.id === source.id) ?? -1;
  if (index < 0) return null;
  const limit = source.kind === "lesson" ? 100 : 50;
  if (collection.length >= limit) {
    throw new Error(`This collection has reached its limit of ${limit} items.`);
  }
  const copy = structuredClone(collection[index]);
  copy.id = crypto.randomUUID();
  copy.title = `${(copy.title || "Untitled").slice(0, 193)} (copy)`;
  if (copy.modules) {
    copy.modules.forEach((module) => {
      module.id = crypto.randomUUID();
      module.lessons?.forEach((lesson) => {
        lesson.id = crypto.randomUUID();
      });
    });
  } else if (copy.lessons) {
    copy.lessons.forEach((lesson) => {
      lesson.id = crypto.randomUUID();
    });
  }
  collection.splice(index + 1, 0, copy);
  if (lessonCount(next) > 500)
    throw new Error("A curriculum can contain up to 500 lessons.");
  return { sections: next, copy };
}
