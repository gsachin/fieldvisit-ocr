import type { ReactNode } from "react";

export function EmptyState({
  title,
  body,
  action,
  role,
}: {
  title: string;
  body: string;
  action?: ReactNode;
  role?: "status";
}) {
  return (
    <div className="empty" role={role}>
      <strong>{title}</strong>
      <span>{body}</span>
      {action}
    </div>
  );
}
