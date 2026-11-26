import type { Attachment } from "@/domain/types";

const KIND_LABELS: Record<string, string> = {
  centre_photo: "Centre photo",
  serial_photo: "Nameplate",
  material_slip: "Material slip",
  completion_evidence: "Completion evidence",
  other: "Evidence",
};

export function AttachmentGrid({ items }: { items: Attachment[] }) {
  if (!items.length) {
    return <p className="muted">No evidence uploaded.</p>;
  }
  return (
    <div className="evidence-grid">
      {items.map((item) =>
        item.mime.startsWith("image/") ? (
          <a
            key={item.id}
            href={`/api/attachments/${item.id}`}
            target="_blank"
            rel="noreferrer"
            className="evidence-item"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/attachments/${item.id}`}
              alt={`${KIND_LABELS[item.kind] ?? "Evidence"} ${item.original_filename ?? ""}`}
              loading="lazy"
            />
            <span className="evidence-label">
              {KIND_LABELS[item.kind] ?? "Evidence"}
            </span>
          </a>
        ) : (
          <a
            key={item.id}
            href={`/api/attachments/${item.id}`}
            target="_blank"
            rel="noreferrer"
            className="evidence-file"
          >
            <span className="file-ext">
              {(item.mime.split("/")[1] ?? "file").slice(0, 4).toUpperCase()}
            </span>
            <span>{item.original_filename ?? "Document"}</span>
          </a>
        ),
      )}
    </div>
  );
}
