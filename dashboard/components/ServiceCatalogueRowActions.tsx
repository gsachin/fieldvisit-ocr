"use client";

export function ServiceCatalogueRowActions({
  serviceId,
  name,
}: {
  serviceId: string;
  name: string;
}) {
  function openEditor() {
    const details = document.getElementById(
      `service-${serviceId}`,
    ) as HTMLDetailsElement | null;
    if (details && !details.open) details.open = true;
    window.requestAnimationFrame(() => {
      document.getElementById(`service-${serviceId}-name`)?.focus();
    });
  }

  return (
    <>
      <button
        type="button"
        className="btn row-action-btn"
        aria-label={`Edit ${name}`}
        onClick={openEditor}
      >
        Edit
      </button>
      <a
        className="inline-link"
        href={`/audit?entity=service_catalogue&entity_id=${serviceId}`}
      >
        History
      </a>
    </>
  );
}
