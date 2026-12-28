import type { ReactNode } from "react";

/**
 * Shared semantic table with server-driven sort headers (T12 / WEB-02).
 *
 * Sorting never happens in the browser: every sortable header is a GET form
 * button that reloads the page with the allow-listed sort value in the URL.
 * The cursor/page params are deliberately not carried, so changing sort
 * starts from the first page; filters and the other base params are kept.
 * Headers are uppercased by CSS via the shared `grid-th` class; the DOM and
 * accessible text stay in normal case.
 */

export interface DataTableColumn<Row> {
  key: string;
  label: string;
  render: (row: Row) => ReactNode;
  sortAsc?: string;
  sortDesc?: string;
  headerClassName?: string;
  cellClassName?: string;
  dataLabel?: string;
}

export interface DataTableSortConfig {
  param: string;
  value: string;
  defaultSort: string;
  basePath: string;
  baseParams: Record<string, string>;
}

export interface DataTableProps<Row> {
  caption: string;
  columns: DataTableColumn<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string;
  className?: string;
  sort?: DataTableSortConfig;
}

export function DataTable<Row>({
  caption,
  columns,
  rows,
  rowKey,
  className,
  sort,
}: DataTableProps<Row>) {
  return (
    <table className={className ?? "data-table"}>
      <caption>{caption}</caption>
      <thead>
        <tr>
          {columns.map((column) => {
            const sortable = Boolean(column.sortAsc && column.sortDesc);
            if (!sortable || !sort) {
              return (
                <th
                  key={column.key}
                  scope="col"
                  className={["grid-th", column.headerClassName]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <span className="grid-head-label">{column.label}</span>
                </th>
              );
            }
            const activeAsc = sort.value === column.sortAsc;
            const activeDesc = sort.value === column.sortDesc;
            const active = activeAsc || activeDesc;
            const ariaSort = activeAsc
              ? "ascending"
              : activeDesc
                ? "descending"
                : "none";
            const nextSort = activeAsc
              ? column.sortDesc
              : activeDesc
                ? column.sortAsc
                : column.sortAsc;
            const nextDirection =
              activeAsc ? "descending" : "ascending";
            const indicator = activeAsc ? "▲" : activeDesc ? "▼" : "↕";
            return (
              <th
                key={column.key}
                scope="col"
                aria-sort={ariaSort}
                className={["grid-th", column.headerClassName]
                  .filter(Boolean)
                  .join(" ")}
              >
                <form
                  method="get"
                  action={sort.basePath}
                  className="grid-sort-form"
                >
                  {Object.entries(sort.baseParams).map(([name, value]) => (
                    <input
                      key={name}
                      type="hidden"
                      name={name}
                      value={value}
                    />
                  ))}
                  {nextSort && nextSort !== sort.defaultSort ? (
                    <input
                      type="hidden"
                      name={sort.param}
                      value={nextSort}
                    />
                  ) : null}
                  <button
                    type="submit"
                    className="grid-sort-button"
                    aria-label={`Sort by ${column.label} ${nextDirection}`}
                  >
                    <span className="grid-head-label">{column.label}</span>
                    <span
                      className="grid-sort-indicator"
                      aria-hidden="true"
                    >
                      {indicator}
                    </span>
                  </button>
                </form>
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={rowKey(row)}>
            {columns.map((column) => (
              <td
                key={column.key}
                data-label={column.dataLabel ?? column.label}
                className={column.cellClassName}
              >
                {column.render(row)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
