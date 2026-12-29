import type { Attachment, QuotationAttachment } from "@/domain/types";

const KIND_LABELS: Record<string, string> = {
  centre_photo: "Centre photo",
  serial_photo: "Nameplate",
  material_slip: "Material slip",
  completion_evidence: "Completion evidence",
  quotation_note: "Quotation context",
  other: "Evidence",
};

/**
 * Accepts either full evidence attachments or the lighter quotation context
 * metadata (QuotationAttachmentOut has no kind/original_filename; CQW Phase 5).
 */
type GridAttachment = Pick<Attachment, "id" | "mime"> &
  Partial<Pick<Attachment, "kind" | "original_filename">> &
  Partial<Pick<QuotationAttachment, "filename" | "size_bytes" | "created_at">>;

export function AttachmentGrid({
  items,
  emptyText = "No evidence uploaded.",
}: {
  items: GridAttachment[];
  emptyText?: string;
}) {
  if (!items.length) {
    return <p className="muted">{emptyText}</p>;
  }
  const labelFor = (item: GridAttachment) => {
    if (item.kind) return KIND_LABELS[item.kind] ?? "Evidence";
    return KIND_LABELS.quotation_note;
  };
  const filenameFor = (item: GridAttachment) =>
    item.original_filename ?? item.filename ?? "Document";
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
              alt={`${labelFor(item)} ${filenameFor(item)}`}
              loading="lazy"
            />
            <span className="evidence-label">{labelFor(item)}</span>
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
            <span>{filenameFor(item)}</span>
          </a>
        ),
      )}
    </div>
  );
}
