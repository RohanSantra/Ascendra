import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  Info,
  ShieldAlert
} from "@/components/ui/icons.jsx";

import { Badge } from "@/components/ui/Badge.jsx";
import { Card } from "@/components/ui/Card.jsx";

/**
 * Supported backend status presentation.
 *
 * These values describe existing backend membership and trainer approval
 * states. They are presentation labels, not locally inferred permissions.
 */
const STATUS_CONFIG = {
  pending: {
    label: "Pending review",
    tone: "warning",
    icon: Clock3,
    title: "Your application is under review",
    description:
      "Your application has been submitted successfully. You can return to Ascendra to check its status."
  },
  approved: {
    label: "Approved",
    tone: "success",
    icon: CheckCircle2,
    title: "Your application has been approved",
    description:
      "The backend has confirmed your approval. You can continue to the next available step."
  },
  rejected: {
    label: "Rejected",
    tone: "danger",
    icon: AlertCircle,
    title: "Your application was not approved",
    description:
      "The application was reviewed but not approved. Review the feedback below if it is available."
  },
  suspended: {
    label: "Suspended",
    tone: "danger",
    icon: ShieldAlert,
    title: "Your access is currently suspended",
    description:
      "Your current status does not allow you to proceed. Contact your organisation's authorised administrator if you need assistance."
  },
  active: {
    label: "Active",
    tone: "success",
    icon: CheckCircle2,
    title: "Your organisation is active",
    description:
      "The backend confirms that your organisation is active on Ascendra."
  },
  deactivated: {
    label: "Deactivated",
    tone: "neutral",
    icon: Info,
    title: "Your organisation is deactivated",
    description:
      "Your organisation is currently deactivated. Contact the appropriate administrator for further assistance."
  }
};

/**
 * Displays a backend-derived onboarding or membership status.
 *
 * The parent must pass the actual status received from the backend.
 * This component never determines approval, changes membership state,
 * or grants access.
 *
 * @param {object} props Component properties.
 * @param {string} props.status Backend status value.
 * @param {string} [props.title] Optional title override.
 * @param {string} [props.description] Optional description override.
 * @param {string} [props.subject] Optional organisation or membership name.
 * @param {string} [props.reason] Backend-provided rejection or status reason.
 * @param {string} [props.label] Optional badge label override.
 * @param {"neutral"|"success"|"warning"|"danger"} [props.tone]
 *   Optional semantic badge tone override.
 * @param {React.ReactNode} [props.children] Additional explanatory content.
 * @param {string} [props.className] Optional additional classes.
 */
export function OnboardingStatusCard({
  status,
  title,
  description,
  subject,
  reason,
  label,
  tone,
  children,
  className = ""
}) {
  const normalizedStatus =
    typeof status === "string" ? status.toLowerCase() : "";

  const config = STATUS_CONFIG[normalizedStatus];

  if (!config) {
    return null;
  }

  const Icon = config.icon;

  return (
    <Card aria-live="polite" className={`space-y-4 ${className}`}>
      <div className="flex items-start gap-3">
        <span
          className="bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-lg"
          aria-hidden="true"
        >
          <Icon size={20} strokeWidth={1.8} />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-foreground text-base font-semibold">
              {title || config.title}
            </h2>

            <Badge tone={tone || config.tone}>{label || config.label}</Badge>
          </div>

          <p className="text-muted-foreground mt-2 text-sm leading-6">
            {description || config.description}
          </p>
        </div>
      </div>

      {subject ? (
        <div className="border-border border-t pt-3">
          <p className="text-muted-foreground text-xs font-medium">
            Application or membership
          </p>

          <p className="text-foreground mt-1 text-sm font-medium">{subject}</p>
        </div>
      ) : null}

      {reason ? (
        <div className="border-border bg-muted/50 rounded-md border p-3">
          <p className="text-foreground text-xs font-semibold">
            Additional information
          </p>

          <p className="text-muted-foreground mt-1 text-sm leading-6">
            {reason}
          </p>
        </div>
      ) : null}

      {children ? (
        <div className="border-border border-t pt-3">{children}</div>
      ) : null}
    </Card>
  );
}
