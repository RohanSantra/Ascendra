import { Fragment, isValidElement, useEffect, useRef, useState } from "react";
import { MoveHorizontal } from "@/components/ui/icons.jsx";
import { Button } from "@/components/ui/Button.jsx";
import { Link } from "react-router";
import { DataTableActionsPopover } from "@/components/shared/DataTableActionsPopover.jsx";
import { useTableDensity } from "@/lib/ui/viewPreferences.js";
import { getColumnIcon } from "@/components/ui/featureIcons.js";
import { cn } from "@/lib/utils/cn.js";

const DEFAULT_COLUMN_WIDTHS = {
  action: 11.5,
  description: 21,
  identity: 16,
  date: 11,
  id: 12,
  numeric: 8,
  status: 9,
  default: 12
};

function isActionColumn(column) {
  return (
    column.actions === true ||
    /(^|[\s_-])actions?($|[\s_-])/i.test(
      `${column.key ?? ""} ${column.label ?? ""}`
    )
  );
}

function countActionControls(node) {
  if (Array.isArray(node))
    return node.reduce((count, child) => count + countActionControls(child), 0);
  if (!isValidElement(node)) return 0;

  const type = node.type;
  if (
    type === "button" ||
    type === "a" ||
    type === "summary" ||
    type === Button ||
    type === Link ||
    type?.render?.name === "Button" ||
    type?.name === "Button" ||
    type?.displayName?.endsWith("Button")
  )
    return 1;

  if (type === Fragment) return countActionControls(node.props.children);
  if (typeof type === "string") return countActionControls(node.props.children);

  const componentName =
    type?.displayName ?? type?.render?.name ?? type?.name ?? "";
  return /action|button|link|menu|download|preview|details|open/i.test(
    componentName
  )
    ? 1
    : 0;
}

/** Avoid wrapping a row that already owns its accessible actions menu. */
function containsActionMenu(node) {
  if (Array.isArray(node)) return node.some(containsActionMenu);
  if (!isValidElement(node)) return false;

  const type = node.type;
  const componentName =
    type?.displayName ?? type?.render?.name ?? type?.name ?? "";
  if (/^(TableActionsMenu|DataTableActionsPopover)$/.test(componentName)) {
    return true;
  }

  if (type === Fragment || typeof type === "string") {
    return containsActionMenu(node.props.children);
  }

  return false;
}

function inferColumnWidth(column) {
  const description = `${column.key ?? ""} ${column.label ?? ""}`.toLowerCase();

  if (column.width) return column.width;
  if (isActionColumn(column)) return DEFAULT_COLUMN_WIDTHS.action;
  if (column.numeric) return DEFAULT_COLUMN_WIDTHS.numeric;
  if (
    /description|comment|message|reason|details|summary|feedback|notes/.test(
      description
    )
  )
    return DEFAULT_COLUMN_WIDTHS.description;
  if (/date|time|created|updated|due|expiry|expires|issued/.test(description))
    return DEFAULT_COLUMN_WIDTHS.date;
  if (/(^|[\s_-])(id|reference|email|identifier)([\s_-]|$)/.test(description))
    return DEFAULT_COLUMN_WIDTHS.id;
  if (/status|state|role|type|category|priority|level|result/.test(description))
    return DEFAULT_COLUMN_WIDTHS.status;
  if (
    /name|title|course|organization|organisation|trainer|learner|member|user|subject/.test(
      description
    )
  )
    return DEFAULT_COLUMN_WIDTHS.identity;

  return DEFAULT_COLUMN_WIDTHS.default;
}

function cssWidth(width) {
  return typeof width === "number" ? `${width}rem` : width;
}

function widthInRem(width) {
  if (typeof width === "number") return width;
  if (typeof width !== "string") return 12;
  const remWidth = width.match(/([\d.]+)rem$/);
  if (remWidth) return Number(remWidth[1]);
  const pixelWidth = width.match(/([\d.]+)px$/);
  if (pixelWidth) return Number(pixelWidth[1]) / 16;
  return 12;
}

function getColumnAlignment(column) {
  return column.align ?? (column.numeric ? "right" : "left");
}

function canBreakAnywhere(column) {
  return (
    column.breakAnywhere ||
    /(^|[\s_-])(id|reference|email|identifier)([\s_-]|$)/i.test(
      `${column.key ?? ""} ${column.label ?? ""}`
    )
  );
}

function renderEmptyState(empty, caption) {
  return (
    empty ?? (
      <div className="text-muted-foreground px-4 py-9 text-center text-sm">
        No {caption || "records"} to show.
      </div>
    )
  );
}

/** Responsive, consistently styled semantic table for dense data views. */
export function DataTable({
  caption,
  columns,
  rows,
  getRowKey,
  rowHeader,
  minWidth,
  empty,
  className,
  view = "list"
}) {
  const safeColumns = Array.isArray(columns) ? columns : [];
  const safeRows = Array.isArray(rows) ? rows : [];
  const tableCaption = caption || "Data table";
  const emptyState = renderEmptyState(empty, caption?.toLowerCase());
  const viewportRef = useRef(null);
  const [hasHorizontalOverflow, setHasHorizontalOverflow] = useState(false);
  const density = useTableDensity();

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || view === "grid") return;

    const measureOverflow = () => {
      const next = viewport.scrollWidth > viewport.clientWidth + 2;
      setHasHorizontalOverflow((current) =>
        current === next ? current : next
      );
    };

    measureOverflow();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measureOverflow);
      return () => window.removeEventListener("resize", measureOverflow);
    }

    const observer = new ResizeObserver(measureOverflow);
    observer.observe(viewport);
    const table = viewport.querySelector("table");
    if (table) observer.observe(table);
    return () => observer.disconnect();
  }, [minWidth, safeColumns.length, safeRows.length, view]);

  const getValue = (column, row, index) => {
    const value = column.render
      ? column.render(row, index)
      : (row?.[column.key] ?? "—");

    return value ?? "—";
  };

  if (view === "grid") {
    const titleColumn =
      safeColumns.find(
        (column) => column.rowHeader || rowHeader === column.key
      ) ?? safeColumns[0];

    return (
      <div
        data-slot="responsive-data-table"
        className={cn("collection-grid grid min-w-0", className)}
        role="region"
        aria-label={`${caption || "Data"} cards`}
      >
        {safeRows.map((row, index) => (
          <article
            key={getRowKey?.(row, index) ?? row?.id ?? row?._id ?? index}
            className="border-border bg-card @container min-w-0 rounded-2xl border p-[var(--surface-padding)] shadow-xs"
          >
            {titleColumn ? (
              <h3 className="text-foreground border-border mb-3 min-w-0 border-b pb-3 text-sm leading-5 font-semibold break-words">
                {getValue(titleColumn, row, index)}
              </h3>
            ) : null}
            <dl className="grid min-w-0 grid-cols-1 gap-x-4 gap-y-3 @min-[18rem]:grid-cols-2">
              {safeColumns
                .filter((column) => column.key !== titleColumn?.key)
                .map((column) => {
                  const actionColumn = isActionColumn(column);
                  const value = getValue(column, row, index);
                  const shouldGroupActions =
                    actionColumn &&
                    !containsActionMenu(value) &&
                    column.actionMenu !== false &&
                    (column.actionMenu === true ||
                      countActionControls(value) > 0);
                  const actionLabel =
                    typeof column.actionLabel === "function"
                      ? column.actionLabel(row, index)
                      : `Actions for ${tableCaption} row ${index + 1}`;
                  const FieldIcon = getColumnIcon(column.label, column.key);

                  return (
                    <div
                      key={column.key}
                      className={cn(
                        "min-w-0",
                        actionColumn &&
                          "border-border col-span-full border-t pt-3"
                      )}
                    >
                      <dt className="text-muted-foreground inline-flex items-center gap-1.5 text-xs font-medium">
                        {FieldIcon ? (
                          <FieldIcon
                            size={13}
                            strokeWidth={1.8}
                            className="shrink-0 opacity-80"
                            aria-hidden="true"
                          />
                        ) : null}
                        <span>{column.label}</span>
                      </dt>
                      <dd
                        className={cn(
                          "text-foreground mt-1 min-w-0 text-sm leading-5 break-words",
                          column.numeric && "tabular-nums",
                          actionColumn && "data-table-actions"
                        )}
                      >
                        {actionColumn ? (
                          <div className="data-table-action-items">
                            {shouldGroupActions ? (
                              <DataTableActionsPopover label={actionLabel}>
                                {value}
                              </DataTableActionsPopover>
                            ) : (
                              value
                            )}
                          </div>
                        ) : (
                          value
                        )}
                      </dd>
                    </div>
                  );
                })}
            </dl>
          </article>
        ))}
        {safeRows.length === 0 ? (
          <div className="col-span-full">{emptyState}</div>
        ) : null}
      </div>
    );
  }

  const columnWidths = safeColumns.map(inferColumnWidth);
  const hasExplicitColumnWidths = safeColumns.some((column) => column.width);
  const totalColumnWidth = columnWidths.reduce(
    (sum, width) => sum + widthInRem(width),
    0
  );
  const proportionalColumnWidths = columnWidths.map(
    (width) => `${(widthInRem(width) / totalColumnWidth) * 100}%`
  );
  const computedMinWidth = `${Math.max(32, totalColumnWidth)}rem`;
  return (
    <div data-slot="responsive-data-table" className="min-w-0">
      {hasHorizontalOverflow ? (
        <div className="data-table-overflow-cue text-muted-foreground flex justify-start pb-2 text-xs">
          <span className="border-border bg-muted/35 inline-flex min-h-7 items-center gap-1.5 rounded-full border px-2.5">
            <MoveHorizontal size={13} aria-hidden="true" />
            Scroll sideways for more columns
          </span>
        </div>
      ) : null}
      <div
        data-slot="data-table-viewport"
        ref={viewportRef}
        data-overflow={hasHorizontalOverflow}
        className={cn(
          "data-table-viewport border-border focus-visible:ring-ring bg-card min-w-0 overflow-x-auto overscroll-x-contain rounded-2xl border shadow-xs focus-visible:ring-2 focus-visible:outline-none",
          className
        )}
        tabIndex={0}
        role="region"
        aria-label={`${tableCaption} table`}
        aria-description="On compact screens, scroll horizontally to view additional columns."
      >
        <table
          data-density={density}
          className="data-table-native w-full table-fixed border-separate border-spacing-0 text-left text-sm"
          style={{ minWidth: minWidth ?? computedMinWidth }}
        >
          <caption className="sr-only">{tableCaption}</caption>
          <colgroup>
            {safeColumns.map((column, index) => (
              <col
                key={column.key}
                style={{
                  width: hasExplicitColumnWidths
                    ? cssWidth(columnWidths[index])
                    : proportionalColumnWidths[index]
                }}
              />
            ))}
          </colgroup>
          <thead className="bg-muted text-muted-foreground sticky top-0 z-10 text-[13px] font-semibold">
            <tr>
              {safeColumns.map((column, index) => (
                <th
                  key={column.key}
                  scope="col"
                  className={cn(
                    "border-border min-w-0 border-b px-3 py-3 align-middle leading-4 break-words whitespace-normal sm:px-4 sm:py-3.5",
                    index === 0 &&
                      "data-table-sticky-column data-table-sticky-header",
                    getColumnAlignment(column) === "right" && "text-right",
                    getColumnAlignment(column) === "center" && "text-center",
                    column.headerClassName
                  )}
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {safeRows.map((row, index) => (
              <tr
                key={getRowKey?.(row, index) ?? row?.id ?? row?._id ?? index}
                className="data-table-row"
              >
                {safeColumns.map((column, columnIndex) => {
                  const value = getValue(column, row, index);
                  const isRowHeader =
                    rowHeader === column.key || column.rowHeader;
                  const actionColumn = isActionColumn(column);
                  const shouldGroupActions =
                    actionColumn &&
                    !containsActionMenu(value) &&
                    column.actionMenu !== false &&
                    (column.actionMenu === true ||
                      countActionControls(value) > 0);
                  const actionLabel =
                    typeof column.actionLabel === "function"
                      ? column.actionLabel(row, index)
                      : `Actions for ${tableCaption} row ${index + 1}`;
                  const Cell = isRowHeader ? "th" : "td";

                  return (
                    <Cell
                      key={column.key}
                      scope={isRowHeader ? "row" : undefined}
                      data-label={isRowHeader ? undefined : column.label}
                      className={cn(
                        "border-border/70 text-foreground min-w-0 border-b px-3 py-3 align-middle text-sm leading-5 break-words sm:px-4 sm:py-3.5",
                        columnIndex === 0 && "data-table-sticky-column",
                        isRowHeader && "font-medium",
                        (column.nowrap || actionColumn) && "whitespace-nowrap",
                        column.truncate && "truncate",
                        canBreakAnywhere(column) && "[overflow-wrap:anywhere]",
                        getColumnAlignment(column) === "right" &&
                          !isRowHeader &&
                          "text-right tabular-nums",
                        getColumnAlignment(column) === "center" &&
                          "text-center",
                        column.cellClassName
                      )}
                    >
                      {actionColumn ? (
                        <div className="data-table-action-items">
                          {shouldGroupActions ? (
                            <DataTableActionsPopover label={actionLabel}>
                              {value}
                            </DataTableActionsPopover>
                          ) : (
                            value
                          )}
                        </div>
                      ) : (
                        value
                      )}
                    </Cell>
                  );
                })}
              </tr>
            ))}
            {safeRows.length === 0 ? (
              <tr>
                <td colSpan={Math.max(1, safeColumns.length)} className="p-0">
                  {emptyState}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
