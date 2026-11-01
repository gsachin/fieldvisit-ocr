import { formatValue } from "@/lib/format";

export interface DiffRow {
  label: string;
  current?: unknown;
  proposed?: unknown;
  changed?: boolean;
}

export function DiffTable({
  rows,
  mode,
}: {
  rows: DiffRow[];
  mode: "create" | "update";
}) {
  return (
    <table className="diff">
      <thead>
        <tr>
          <th scope="col">Field</th>
          {mode === "update" ? <th scope="col">Current</th> : null}
          <th scope="col">{mode === "update" ? "Proposed" : "Value"}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.label} className={row.changed ? "changed" : undefined}>
            <td className="diff-field">
              {row.label}
              {row.changed ? <span className="change-mark">changed</span> : null}
            </td>
            {mode === "update" ? (
              <td className={row.current ? "value" : "value empty"}>
                {formatValue(row.current)}
              </td>
            ) : null}
            <td className={row.proposed ? "value" : "value empty"}>
              {formatValue(row.proposed)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
