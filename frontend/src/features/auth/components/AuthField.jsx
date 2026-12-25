import { CircleAlert } from "@/components/ui/icons.jsx";

/**
 * Shared accessible form-field wrapper.
 *
 * Input components are supplied through children so each form can retain
 * the correct native input type and React Hook Form registration.
 */
export function AuthField({ id, label, error, children, hint }) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;

  const describedBy =
    [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") ||
    undefined;

  return (
    <div className="auth-field min-w-0 space-y-2.5">
      <label
        className="auth-field-label text-foreground block text-sm font-semibold"
        htmlFor={id}
      >
        {label}
      </label>

      {typeof children === "function"
        ? children({
            "aria-invalid": Boolean(error),
            "aria-describedby": describedBy,
            "data-auth-input": "true"
          })
        : children}

      {hint && (
        <p
          id={hintId}
          className="auth-field-hint text-muted-foreground text-xs"
        >
          {hint}
        </p>
      )}

      {error && (
        <p
          id={errorId}
          className="text-destructive inline-flex items-start gap-1.5 text-xs leading-5 font-medium"
          role="alert"
        >
          <CircleAlert
            size={14}
            className="mt-0.5 shrink-0"
            aria-hidden="true"
          />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
