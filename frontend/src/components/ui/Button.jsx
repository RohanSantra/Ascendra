import { forwardRef } from "react";
import { Slot } from "@radix-ui/react-slot";
import { cloneElement, isValidElement } from "react";
import { LoaderCircle } from "@/components/ui/icons.jsx";

import { cn } from "@/lib/utils/cn.js";

/**
 * Semantic button variants.
 *
 * All colors are derived from the global design system.
 * No component-specific color values are defined here.
 */
const variants = {
  primary:
    "border-transparent bg-primary text-primary-foreground shadow-xs hover:brightness-95",

  secondary:
    "border-secondary/20 bg-secondary/10 text-secondary hover:bg-secondary/15",

  outline:
    "border-border bg-card text-foreground hover:bg-accent hover:text-accent-foreground",

  ghost:
    "border-transparent bg-transparent text-foreground hover:bg-accent hover:text-accent-foreground",

  danger:
    "border-transparent bg-destructive text-destructive-foreground hover:bg-destructive/90"
};

/**
 * Shared button primitive.
 *
 * Features:
 * - Consistent sizing and visual variants.
 * - Forwarded refs for integration with other UI primitives.
 * - Radix Slot support for composing styles onto child elements.
 * - Accessible keyboard focus and disabled states.
 */
export const Button = forwardRef(function Button(
  {
    asChild = false,
    children,
    variant = "primary",
    size = "md",
    className,
    type = "button",
    loading = false,
    disabled = false,
    onClick,
    onKeyDown,
    tabIndex,
    ...props
  },
  ref
) {
  const Component = asChild ? Slot : "button";
  const isDisabled = disabled || loading;
  const preventDisabledAction = (event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  const preventDisabledKeyboardAction = (event) => {
    if (event.key === "Enter" || event.key === " ") {
      preventDisabledAction(event);
    }
  };
  const handleClick = isDisabled && asChild ? preventDisabledAction : onClick;
  const handleKeyDown =
    isDisabled && asChild ? preventDisabledKeyboardAction : onKeyDown;
  const child =
    asChild && isDisabled && isValidElement(children)
      ? cloneElement(children, {
          "aria-disabled": true,
          tabIndex: -1,
          onClick: preventDisabledAction,
          onKeyDown: preventDisabledKeyboardAction
        })
      : children;

  return (
    <Component
      ref={ref}
      {...(!asChild ? { type } : {})}
      className={cn(
        "button-focus-ring inline-flex min-h-11 max-w-full items-center justify-center gap-2 rounded-lg border px-4 text-sm leading-5 font-semibold transition-[background-color,border-color,color,box-shadow,transform] duration-150 active:translate-y-px motion-reduce:transition-none motion-reduce:active:translate-y-0 [&>svg]:shrink-0",
        "focus-visible:ring-ring focus-visible:ring-offset-background focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none",
        "disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50",
        size === "sm" && "min-h-10 px-3 text-[0.8125rem]",
        size === "md" && "min-h-11 px-4",
        size === "lg" && "min-h-12 px-5 text-base",
        variants[variant],
        className
      )}
      {...props}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      tabIndex={asChild && isDisabled ? -1 : tabIndex}
      aria-disabled={asChild && isDisabled ? true : undefined}
      disabled={!asChild ? isDisabled : undefined}
      aria-busy={loading || undefined}
    >
      {asChild ? (
        child
      ) : (
        <>
          {loading ? (
            <LoaderCircle
              size={16}
              className="shrink-0 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
          ) : null}
          {children}
        </>
      )}
    </Component>
  );
});
