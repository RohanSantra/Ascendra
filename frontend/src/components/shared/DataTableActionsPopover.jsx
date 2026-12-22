import { cloneElement, Fragment, isValidElement, useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Link } from "react-router";
import {
  ChevronDown,
  ListChecks,
  MoreHorizontal
} from "@/components/ui/icons.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { getActionIcon } from "@/components/ui/featureIcons.js";
import { cn } from "@/lib/utils/cn.js";

function isMenuControl(type) {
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

function isDangerMenuControl(element) {
  const className = element.props.className ?? "";

  return (
    element.props.variant === "danger" ||
    /(?:^|\s)(?:bg|text)-destructive(?:\/[\w.%-]+)?(?:\s|$)/.test(className)
  );
}

function countMenuControls(node) {
  if (Array.isArray(node)) {
    return node.reduce((count, child) => count + countMenuControls(child), 0);
  }

  if (!isValidElement(node)) return 0;
  if (isMenuControl(node.type)) return 1;
  if (node.type === Fragment || typeof node.type === "string") {
    return countMenuControls(node.props.children);
  }

  return 0;
}

/** Adds menu-item keyboard behavior while retaining each control's handler. */
function renderMenuActions(node, key = "action") {
  if (Array.isArray(node)) {
    return node.map((child, index) =>
      renderMenuActions(child, `${key}-${index}`)
    );
  }

  if (!isValidElement(node)) return node;

  if (node.type === Fragment) {
    return cloneElement(
      node,
      { key },
      renderMenuActions(node.props.children, key)
    );
  }

  if (isMenuControl(node.type)) {
    const ActionIcon =
      typeof node.props.children === "string"
        ? getActionIcon(node.props.children, isDangerMenuControl(node))
        : null;
    const menuControl = ActionIcon
      ? cloneElement(
          node,
          {},
          <>
            <ActionIcon size={15} strokeWidth={1.8} aria-hidden="true" />
            {node.props.children}
          </>
        )
      : node;

    return (
      <DropdownMenu.Item
        key={key}
        asChild
        className="table-action-menu-item"
        data-menu-danger={isDangerMenuControl(node) || undefined}
      >
        {menuControl}
      </DropdownMenu.Item>
    );
  }

  if (typeof node.type === "string" && node.props.children) {
    const isActionGroup = countMenuControls(node.props.children) > 1;

    return cloneElement(
      node,
      {
        key,
        className: isActionGroup
          ? cn(node.props.className, "data-table-action-menu-group")
          : node.props.className
      },
      renderMenuActions(node.props.children, key)
    );
  }

  return node;
}

/** Places a row's controls in one accessible, portaled Actions dropdown. */
export function DataTableActionsPopover({ label, children }) {
  const [open, setOpen] = useState(false);

  return (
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
          aria-label={label}
          className="data-table-actions-popover border-border bg-popover text-popover-foreground z-[100] max-h-[min(70vh,28rem)] w-[min(18rem,calc(100vw-1.5rem))] overflow-y-auto rounded-xl border p-1.5 shadow-xl"
        >
          <DropdownMenu.Label className="text-muted-foreground inline-flex items-center gap-1.5 px-2.5 py-2 text-[11px] font-semibold">
            <ListChecks size={13} strokeWidth={1.8} aria-hidden="true" />
            Available actions
          </DropdownMenu.Label>
          <DropdownMenu.Separator className="bg-border my-1 h-px" />
          <DropdownMenu.Group className="data-table-actions-list">
            {renderMenuActions(children)}
          </DropdownMenu.Group>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
