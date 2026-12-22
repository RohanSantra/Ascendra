import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { cloneElement, isValidElement, useState } from "react";
import { Link } from "react-router";
import {
  ChevronDown,
  ListChecks,
  MoreHorizontal
} from "@/components/ui/icons.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { getActionIcon } from "@/components/ui/featureIcons.js";
import { cn } from "@/lib/utils/cn.js";

const itemClassName =
  "table-action-menu-item flex min-h-10 w-full cursor-default items-center gap-2 rounded-lg px-3 py-2 text-left text-sm outline-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50";

function isDirectMenuControl(element) {
  if (!isValidElement(element)) return false;
  const type = element.type;
  return (
    type === "button" ||
    type === "a" ||
    type === Button ||
    type === Link ||
    type?.name === "Link" ||
    type?.render?.name === "Button" ||
    type?.name === "Button" ||
    type?.displayName?.endsWith("Button")
  );
}

/** Consistent, portaled row actions that stay usable inside horizontally scrolling tables. */
export function TableActionsMenu({
  actions = [],
  primary,
  label = "Actions",
  emptyMessage = "No actions available.",
  className
}) {
  const availableActions = actions.filter(Boolean);
  const [open, setOpen] = useState(false);
  const closeMenu = () => setOpen(false);
  const primaryControl = isDirectMenuControl(primary)
    ? cloneElement(primary, {
        onClick: (event) => {
          closeMenu();
          primary.props.onClick?.(event);
        }
      })
    : primary;

  return (
    <div className={cn("flex min-w-0 items-center", className)}>
      <DropdownMenu.Root open={open} onOpenChange={setOpen}>
        <DropdownMenu.Trigger asChild>
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label={label}
            className="min-h-11 min-w-[108px] justify-between"
          >
            <MoreHorizontal size={15} strokeWidth={1.8} aria-hidden="true" />
            <span>Actions</span>
            <ChevronDown
              size={13}
              strokeWidth={1.8}
              aria-hidden="true"
              className={cn(
                "transition-transform motion-reduce:transition-none",
                open && "rotate-180"
              )}
            />
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={6}
            collisionPadding={12}
            className="table-actions-menu-content border-border bg-popover text-popover-foreground z-[100] max-h-[min(70vh,28rem)] w-[min(18rem,calc(100vw-1.5rem))] origin-[var(--radix-dropdown-menu-content-transform-origin)] overflow-y-auto rounded-xl border p-1.5 shadow-xl"
            onClick={closeMenu}
          >
            <DropdownMenu.Label className="text-muted-foreground inline-flex items-center gap-1.5 px-2.5 py-2 text-[11px] font-semibold">
              <ListChecks size={13} strokeWidth={1.8} aria-hidden="true" />
              {primary ? "Quick action" : "Available actions"}
            </DropdownMenu.Label>
            {primary ? (
              <div className="table-actions-menu-primary">
                {isDirectMenuControl(primary) ? (
                  <DropdownMenu.Item
                    asChild
                    className="table-action-menu-item"
                    onSelect={closeMenu}
                  >
                    {primaryControl}
                  </DropdownMenu.Item>
                ) : (
                  primary
                )}
              </div>
            ) : null}
            {primary && availableActions.length ? (
              <DropdownMenu.Separator className="bg-border my-1 h-px" />
            ) : null}
            {availableActions.length ? (
              <DropdownMenu.Group>
                {availableActions.map((action) => {
                  const ActionIcon =
                    action.icon ?? getActionIcon(action.label, action.danger);
                  return action.to ? (
                    <DropdownMenu.Item
                      key={action.key ?? action.label}
                      asChild
                      disabled={action.disabled}
                      onSelect={closeMenu}
                    >
                      <Link
                        to={action.to}
                        data-menu-danger={action.danger || undefined}
                        className={cn(
                          itemClassName,
                          action.danger && "text-destructive"
                        )}
                      >
                        <ActionIcon
                          size={15}
                          strokeWidth={1.8}
                          aria-hidden="true"
                        />
                        <span>{action.label}</span>
                      </Link>
                    </DropdownMenu.Item>
                  ) : (
                    <DropdownMenu.Item
                      key={action.key ?? action.label}
                      disabled={action.disabled}
                      onSelect={(event) => {
                        closeMenu();
                        action.onSelect?.(event);
                      }}
                      data-menu-danger={action.danger || undefined}
                      className={cn(
                        itemClassName,
                        action.danger && "text-destructive"
                      )}
                    >
                      <ActionIcon
                        size={15}
                        strokeWidth={1.8}
                        aria-hidden="true"
                      />
                      <span>{action.label}</span>
                    </DropdownMenu.Item>
                  );
                })}
              </DropdownMenu.Group>
            ) : null}
            {!primary && !availableActions.length ? (
              <p className="text-muted-foreground px-3 py-2.5 text-xs">
                {emptyMessage}
              </p>
            ) : null}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </div>
  );
}
