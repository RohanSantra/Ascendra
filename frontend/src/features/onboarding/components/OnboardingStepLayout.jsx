/**
 * Shared content layout for onboarding wizard steps.
 *
 * This component owns presentation only. Individual onboarding paths
 * retain control of their fields, validation, submission, and navigation.
 *
 * @param {object} props Component properties.
 * @param {string} [props.eyebrow] Optional section label.
 * @param {string} props.title Step heading.
 * @param {string} [props.description] Supporting step description.
 * @param {React.ReactNode} props.children Step content.
 * @param {React.ReactNode} [props.footer] Optional supplementary content.
 * @param {string} [props.className] Optional additional classes.
 */
export function OnboardingStepLayout({
  eyebrow,
  title,
  description,
  children,
  footer,
  className = ""
}) {
  return (
    <section
      aria-labelledby="onboarding-step-title"
      className={`mx-auto w-full max-w-2xl ${className}`}
    >
      <header className="mb-7 sm:mb-9">
        {eyebrow ? (
          <p className="text-primary mb-3 text-xs font-semibold tracking-[0.12em] uppercase">
            {eyebrow}
          </p>
        ) : null}

        <h1
          id="onboarding-step-title"
          className="text-foreground text-2xl font-semibold tracking-tight sm:text-3xl"
        >
          {title}
        </h1>

        {description ? (
          <p className="text-muted-foreground mt-3 max-w-xl text-sm leading-6 sm:text-base">
            {description}
          </p>
        ) : null}
      </header>

      <div className="min-w-0">{children}</div>

      {footer ? (
        <footer className="border-border mt-8 border-t pt-5">{footer}</footer>
      ) : null}
    </section>
  );
}
