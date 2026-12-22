import { ArrowRight, Building2, Users } from "@/components/ui/icons.jsx";

/**
 * Available public onboarding paths.
 *
 * These values identify frontend wizard paths, not backend roles or
 * permissions. Actual membership roles are selected later in the
 * individual onboarding flow.
 */
export const ONBOARDING_PATH_OPTIONS = Object.freeze({
  INDIVIDUAL: "individual",
  ORGANIZATION: "organization"
});

/**
 * Allows visitors to select their onboarding journey.
 *
 * The parent component owns the selected path and determines the next
 * wizard step. This component does not create accounts, submit
 * applications, or assign backend roles.
 *
 * @param {object} props Component properties.
 * @param {string | null} [props.selectedPath] Currently selected path.
 * @param {(path: string) => void} props.onSelectPath Path selection handler.
 * @param {boolean} [props.disabled] Disable path selection.
 */
export function OnboardingPathSelector({
  selectedPath = null,
  onSelectPath,
  disabled = false
}) {
  const options = [
    {
      id: ONBOARDING_PATH_OPTIONS.INDIVIDUAL,
      title: "I'm an individual",
      description:
        "Join an organisation to participate in learning and capacity-building programmes, or contribute as a trainer.",
      detail: "For trainees and trainers",
      icon: Users
    },
    {
      id: ONBOARDING_PATH_OPTIONS.ORGANIZATION,
      title: "I'm representing an organisation",
      description:
        "Apply to establish your organisation on Ascendra and begin managing its learning and development activities.",
      detail: "For organisations",
      icon: Building2
    }
  ];

  return (
    <section aria-labelledby="onboarding-path-title" className="w-full">
      <div className="mb-7">
        <p className="text-primary mb-3 text-xs font-semibold tracking-[0.12em] uppercase">
          Get started
        </p>

        <h1
          id="onboarding-path-title"
          className="text-foreground text-2xl font-semibold tracking-tight sm:text-3xl"
        >
          How would you like to get started?
        </h1>

        <p className="text-muted-foreground mt-3 max-w-xl text-sm leading-6 sm:text-base">
          Choose the path that best describes you. We'll guide you through the
          relevant steps.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {options.map((option) => {
          const Icon = option.icon;
          const isSelected = selectedPath === option.id;

          return (
            <button
              key={option.id}
              type="button"
              disabled={disabled}
              onClick={() => onSelectPath?.(option.id)}
              aria-pressed={isSelected}
              className={[
                "group flex w-full items-start gap-4 rounded-xl border p-5 text-left transition-colors sm:gap-5 sm:p-6",
                "focus-visible:ring-ring focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none",
                "disabled:pointer-events-none disabled:opacity-60",
                isSelected
                  ? "border-primary bg-primary/5"
                  : "border-border bg-card hover:border-primary/50 hover:bg-accent/40"
              ].join(" ")}
            >
              <span
                className={[
                  "flex size-12 shrink-0 items-center justify-center rounded-lg border transition-colors",
                  isSelected
                    ? "border-primary/20 bg-primary text-primary-foreground"
                    : "border-border bg-background text-muted-foreground group-hover:text-primary"
                ].join(" ")}
                aria-hidden="true"
              >
                <Icon size={22} strokeWidth={1.8} />
              </span>

              <span className="flex min-w-0 flex-1 flex-col">
                <span className="flex items-center justify-between gap-3">
                  <span className="text-foreground text-base font-semibold">
                    {option.title}
                  </span>

                  <ArrowRight
                    size={18}
                    className={[
                      "shrink-0 transition-transform",
                      isSelected
                        ? "text-primary translate-x-0.5"
                        : "text-muted-foreground group-hover:text-primary group-hover:translate-x-0.5"
                    ].join(" ")}
                    aria-hidden="true"
                  />
                </span>

                <span className="text-muted-foreground mt-2 text-sm leading-6">
                  {option.description}
                </span>

                <span className="text-muted-foreground mt-3 text-xs font-medium">
                  {option.detail}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <p className="text-muted-foreground mt-5 text-xs leading-5">
        Already have an Ascendra account? Use the sign-in option above to
        continue with your existing account.
      </p>
    </section>
  );
}
