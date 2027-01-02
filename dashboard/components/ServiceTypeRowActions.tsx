"use client";

export function ServiceTypeRowActions({
  serviceTypeId,
  label,
  active,
}: {
  serviceTypeId: string;
  label: string;
  active: boolean;
}) {
  const prefix = `service-type-${serviceTypeId}`;

  function openEditor(field: "label" | "active") {
    const details = document.getElementById(
      `service-type-${serviceTypeId}`,
    ) as HTMLDetailsElement | null;
    if (details && !details.open) details.open = true;
    window.requestAnimationFrame(() => {
      document.getElementById(`${prefix}-${field}`)?.focus();
    });
  }

  return (
    <>
      <button
        type="button"
        className="btn row-action-btn"
        aria-label={`Edit ${label}`}
        onClick={() => openEditor("label")}
      >
        Edit
      </button>
      <button
        type="button"
        className="btn row-action-btn"
        aria-label={`${active ? "Deactivate" : "Activate"} ${label}`}
        onClick={() => openEditor("active")}
      >
        {active ? "Deactivate" : "Activate"}
      </button>
    </>
  );
}
