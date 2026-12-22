export function CurriculumOutline({ sections, renderLesson }) {
  return (
    <nav
      aria-label="Course curriculum"
      className="max-h-[min(55vh,24rem)] space-y-4 overflow-y-auto lg:max-h-[65vh]"
    >
      {sections.map((section) => (
        <section key={section.id} className="space-y-1.5">
          <h2 className="text-muted-foreground/80 px-2.5 pt-1 text-xs font-semibold tracking-wider uppercase">
            {section.title}
          </h2>
          {section.modules.map((unit) => (
            <div key={unit.id} className="space-y-1">
              <h3 className="text-foreground/90 px-2.5 py-1.5 text-xs font-semibold">
                {unit.title}
              </h3>
              <div className="space-y-1">{unit.lessons.map(renderLesson)}</div>
            </div>
          ))}
        </section>
      ))}
    </nav>
  );
}
