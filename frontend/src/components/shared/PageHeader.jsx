import { createElement } from "react";
import { getFeatureIcon } from "@/components/ui/featureIcons.js";
import { PageGuide } from "./PageGuide.jsx";
import { cn } from "@/lib/utils/cn.js";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  icon,
  help,
  className,
  badges,
  meta,
  footer
}) {
  const Icon = icon ?? getFeatureIcon(title) ?? getFeatureIcon(eyebrow);
  return (
    <div data-slot="page-header" className={cn("page-header-card", className)}>
      <div className="page-header-content">
        <div className="page-header-copy">
          <div className="page-header-context">
            {Icon ? (
              <span className="page-header-icon" aria-hidden="true">
                {createElement(Icon, {
                  size: 17,
                  strokeWidth: 1.8
                })}
              </span>
            ) : eyebrow ? (
              <span className="page-header-context-dot" aria-hidden="true" />
            ) : null}
            {eyebrow ? <p className="page-header-eyebrow">{eyebrow}</p> : null}
            {badges ? <div className="page-header-badges">{badges}</div> : null}
          </div>
          <h1 className="page-header-title">{title}</h1>
          {description ? (
            <p data-slot="page-description" className="page-header-description">
              {description}
            </p>
          ) : null}
          {meta ? <div className="page-header-meta">{meta}</div> : null}
          {help ? (
            <PageGuide title={help.title} className={help.className}>
              {help.content}
            </PageGuide>
          ) : null}
        </div>
        {actions ? <div className="page-header-actions">{actions}</div> : null}
      </div>
      {footer ? <div className="page-header-footer">{footer}</div> : null}
    </div>
  );
}
