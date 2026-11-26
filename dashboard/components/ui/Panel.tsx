import type { ReactNode } from "react";

export function Panel({
  title,
  aside,
  children,
  className = "",
}: {
  title?: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel ${className}`.trim()}>
      {title ? (
        <div className="panel-head">
          <h2 className="panel-title">{title}</h2>
          {aside}
        </div>
      ) : null}
      <div className="panel-body">{children}</div>
    </section>
  );
}
