// @vitest-environment jsdom
/** T12/WEB-02: semantic DataTable headers are URL-driven sort buttons. */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { DataTable, type DataTableColumn } from "./DataTable";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

interface Row {
  id: string;
  name: string;
  note: string;
}

const columns: DataTableColumn<Row>[] = [
  {
    key: "name",
    label: "Name",
    sortAsc: "name_asc",
    sortDesc: "name_desc",
    render: (row) => row.name,
  },
  {
    key: "note",
    label: "Note",
    sortAsc: "note_asc",
    sortDesc: "note_desc",
    render: (row) => row.note,
  },
  {
    key: "open",
    label: "Open",
    cellClassName: "open-cell",
    render: (row) => createElement("a", { href: `/${row.id}` }, "Open"),
  },
];

const rows: Row[] = [{ id: "1", name: "Alpha", note: "First" }];

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function render(sortValue: string) {
  await act(async () => {
    root.render(
      createElement(DataTable<Row>, {
        caption: "Example table",
        columns,
        rows,
        rowKey: (row) => row.id,
        className: "example-table",
        sort: {
          param: "sort",
          value: sortValue,
          defaultSort: "newest",
          basePath: "/example",
          baseParams: { q: "Anita", status: "inactive" },
        },
      }),
    );
  });
}

function header(label: string): HTMLTableCellElement {
  const found = Array.from(container.querySelectorAll("thead th")).find(
    (cell) => cell.querySelector(".grid-head-label")?.textContent === label,
  );
  if (!found) throw new Error(`missing header ${label}`);
  return found as HTMLTableCellElement;
}

function formParams(label: string): Record<string, string> {
  const form = header(label).querySelector("form");
  if (!form) throw new Error(`missing sort form for ${label}`);
  const params: Record<string, string> = {};
  for (const input of Array.from(form.querySelectorAll("input"))) {
    params[input.name] = input.value;
  }
  return params;
}

describe("DataTable T12 sortable headers", () => {
  it("renders normal-case labels in grid-th headers, aria-hidden indicators and data-label cells", async () => {
    await render("newest");
    expect(container.querySelector("caption")?.textContent).toBe("Example table");
    const headers = Array.from(container.querySelectorAll("thead th"));
    expect(headers.map((cell) => cell.textContent?.trim())).toEqual([
      "Name↕",
      "Note↕",
      "Open",
    ]);
    expect(
      headers.map(
        (cell) =>
          cell.querySelector(".grid-head-label")?.textContent,
      ),
    ).toEqual(["Name", "Note", "Open"]);
    expect(headers.every((cell) => cell.classList.contains("grid-th"))).toBe(true);
    expect(
      headers[0]?.querySelector(".grid-sort-indicator")?.getAttribute("aria-hidden"),
    ).toBe("true");
    expect(header("Name").getAttribute("aria-sort")).toBe("none");
    expect(header("Note").getAttribute("aria-sort")).toBe("none");
    expect(header("Open").getAttribute("aria-sort")).toBeNull();
    expect(header("Open").querySelector("button, form")).toBeNull();

    const cells = Array.from(container.querySelectorAll("tbody td"));
    expect(cells.map((cell) => cell.getAttribute("data-label"))).toEqual([
      "Name",
      "Note",
      "Open",
    ]);
    expect(cells[2]?.className).toBe("open-cell");
  });

  it("keeps filters, resets cursor, marks active aria-sort and toggles direction", async () => {
    await render("name_asc");
    expect(header("Name").getAttribute("aria-sort")).toBe("ascending");
    expect(header("Name").querySelector(".grid-sort-indicator")?.textContent).toBe(
      "▲",
    );
    expect(formParams("Name")).toEqual({
      q: "Anita",
      status: "inactive",
      sort: "name_desc",
    });
    expect(
      header("Name").querySelector("button")?.getAttribute("aria-label"),
    ).toBe("Sort by Name descending");

    expect(header("Note").getAttribute("aria-sort")).toBe("none");
    expect(formParams("Note")).toEqual({
      q: "Anita",
      status: "inactive",
      sort: "note_asc",
    });

    await render("note_desc");
    expect(header("Note").getAttribute("aria-sort")).toBe("descending");
    expect(header("Note").querySelector(".grid-sort-indicator")?.textContent).toBe(
      "▼",
    );
    expect(formParams("Note")).toEqual({
      q: "Anita",
      status: "inactive",
      sort: "note_asc",
    });
    expect(
      header("Note").querySelector("button")?.getAttribute("aria-label"),
    ).toBe("Sort by Note ascending");
    expect(header("Name").getAttribute("aria-sort")).toBe("none");
  });

  it("omits the sort hidden input when the target equals the default sort", async () => {
    const defaultColumns: DataTableColumn<Row>[] = [
      {
        key: "name",
        label: "Name",
        sortAsc: "newest",
        sortDesc: "oldest",
        render: (row) => row.name,
      },
    ];
    await act(async () => {
      root.render(
        createElement(DataTable<Row>, {
          caption: "Default sort table",
          columns: defaultColumns,
          rows,
          rowKey: (row) => row.id,
          sort: {
            param: "sort",
            value: "oldest",
            defaultSort: "newest",
            basePath: "/example",
            baseParams: {},
          },
        }),
      );
    });
    const params = formParams("Name");
    expect(params).toEqual({});
    expect(header("Name").getAttribute("aria-sort")).toBe("descending");
  });
});
