import { useState } from "react";
import { BookOpen, Check, Circle, Users } from "lucide-react";
import { AscentIllustration } from "../AscentIllustration.jsx";

const views = {
  Learner: {
    title: "Leadership essentials",
    subtitle: "Learning path",
    items: [
      ["Foundations of leadership", "Complete"],
      ["Giving constructive feedback", "In progress"],
      ["Putting feedback into practice", "Up next"]
    ]
  },
  Trainer: {
    title: "Leadership workshop",
    subtitle: "Course studio",
    items: [
      ["Publish the course outline", "Complete"],
      ["Review learner evidence", "In review"],
      ["Evaluate assessments", "Up next"]
    ]
  },
  Organisation: {
    title: "Leadership programme",
    subtitle: "Team development",
    items: [
      ["Define the required skills", "Complete"],
      ["Match a qualified trainer", "In review"],
      ["Assign the course", "Up next"]
    ]
  }
};

export function WorkspacePreview() {
  const [selected, setSelected] = useState("Learner");
  const view = views[selected];
  return (
    <figure className="border-border bg-secondary/5 min-w-0 rounded-[1.75rem] border p-3 sm:p-6">
      <figcaption className="text-muted-foreground mb-3 flex items-center gap-2 px-1 text-xs font-semibold">
        <Users size={15} aria-hidden="true" />
        Workspace preview
      </figcaption>
      <div className="bg-card border-border overflow-hidden rounded-2xl border shadow-md">
        <div
          role="group"
          aria-label="Preview a workspace role"
          className="grid grid-cols-3 gap-1 p-2"
        >
          {Object.keys(views).map((role) => (
            <button
              key={role}
              type="button"
              aria-pressed={selected === role}
              onClick={() => setSelected(role)}
              className="text-muted-foreground hover:bg-muted aria-pressed:bg-secondary/10 aria-pressed:text-secondary min-h-10 rounded-lg px-1 text-xs font-semibold sm:text-sm"
            >
              {role}
            </button>
          ))}
        </div>
        <div aria-live="polite">
          <div className="relative isolate grid min-h-40 content-end overflow-hidden bg-[#173d3e] p-5 text-white sm:min-h-48 sm:p-7">
            <AscentIllustration className="absolute inset-0 -z-20 size-full [width:100%] object-cover object-right opacity-85" />
            <div
              aria-hidden="true"
              className="absolute inset-0 -z-10 bg-linear-to-r from-[#132f30] via-[#132f30]/80 to-transparent"
            />
            <p className="flex items-center gap-2 text-xs font-medium">
              <BookOpen size={16} aria-hidden="true" />
              {view.subtitle}
            </p>
            <h2 className="mt-2 max-w-[14ch] text-3xl leading-tight font-semibold tracking-tight">
              {view.title}
            </h2>
          </div>
          <ul className="divide-border divide-y px-4 sm:px-6">
            {view.items.map(([label, status], i) => (
              <li
                key={label}
                className="flex items-center gap-3 py-3.5 text-sm"
              >
                {i === 0 ? (
                  <Check
                    className="text-success shrink-0"
                    size={17}
                    aria-hidden="true"
                  />
                ) : (
                  <Circle
                    className={
                      i === 1
                        ? "text-primary shrink-0"
                        : "text-muted-foreground shrink-0"
                    }
                    size={15}
                    aria-hidden="true"
                  />
                )}
                <span className="min-w-0 flex-1 font-medium">{label}</span>
                <span className="text-muted-foreground text-right text-xs">
                  {status}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </figure>
  );
}
