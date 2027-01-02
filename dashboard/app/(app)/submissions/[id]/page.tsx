import Link from "next/link";
import { notFound } from "next/navigation";

import { AttachmentGrid } from "@/components/AttachmentGrid";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatusPill } from "@/components/StatusPill";
import { canAccessPath, homeRouteForRoles } from "@/domain/access";
import { ApiError, apiGet } from "@/infrastructure/api";
import { INTERNAL_ROLES, requireRole } from "@/infrastructure/auth";
import { formatDateTime, formatValue } from "@/lib/format";
import type {
  AddressValues,
  Attachment,
  CentreExtraction,
  Submission,
} from "@/domain/types";

const CENTRE_FIELDS: [keyof CentreExtraction & string, string][] = [
  ["centre_name", "Centre name"],
  ["owner_name", "Owner"],
  ["contact_name", "Contact person"],
  ["phones", "Phones"],
  ["services", "Services"],
  ["working_hours", "Working hours"],
  ["centre_code", "Centre code"],
  ["visit_date", "Visit date"],
];

const ADDRESS_FIELDS: [keyof AddressValues & string, string][] = [
  ["line1", "Address line 1"],
  ["line2", "Address line 2"],
  ["locality", "Locality"],
  ["district", "District"],
  ["state", "State"],
  ["pin", "PIN"],
  ["post_office", "Post Office"],
];

export const metadata = { title: "Submission detail" };

export const dynamic = "force-dynamic";

async function loadSection<T>(
  request: Promise<T>,
  fallback: T,
  label: string,
  warnings: string[],
): Promise<T> {
  try {
    return await request;
  } catch (err) {
    // A missing optional record (404, e.g. report not yet generated) is a
    // normal empty state; auth/network/server failures are surfaced.
    if (err instanceof ApiError && err.status === 404) return fallback;
    warnings.push(label);
    return fallback;
  }
}


export default async function SubmissionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireRole(INTERNAL_ROLES);
  const { id } = await params;

  let submission: Submission | null = null;
  let error: string | null = null;
  try {
    submission = await apiGet<Submission>(
      `/v1/submissions/${id}`,
      session.phone,
    );
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    error =
      err instanceof Error ? err.message : "The submission could not load.";
  }

  if (!submission) {
    return (
      <>
        <PageHeader title="Submission unavailable" />
        <div className="banner banner-error" role="alert">
          {error ?? "The submission could not load."}
        </div>
        <Link
          className="btn"
          href={
            canAccessPath(session.roles, "/queue")
              ? "/queue"
              : homeRouteForRoles(session.roles)
          }
        >
          {canAccessPath(session.roles, "/queue")
            ? "Back to the queue"
            : "Back to your workspace"}
        </Link>
      </>
    );
  }

  const sectionWarnings: string[] = [];
  const attachments = await loadSection(
    apiGet<Attachment[]>(
      `/v1/submissions/${submission.id}/attachments`,
      session.phone,
    ),
    [] as Attachment[],
    "evidence",
    sectionWarnings,
  );
  const extraction = submission.extraction ?? {};
  const address = extraction.address ?? {};

  return (
    <>
      <Breadcrumbs
        route="/submissions/[id]"
        roles={session.roles}
        currentLabel="Submission"
      />

      <PageHeader
        title={extraction.centre_name ?? "Centre submission"}
        subtitle={`Captured ${formatDateTime(submission.received_at)} from ${submission.sender_phone}.`}
        meta={
          <div className="header-pills">
            <StatusPill status={submission.status} />
            <span className="mono">{submission.id.slice(0, 8)}</span>
          </div>
        }
      />

      {sectionWarnings.length > 0 ? (
        <div className="banner banner-warn" role="status">
          Some sections could not be loaded for your role or session (
          {sectionWarnings.join(", ")}).{" "}
          <Link className="inline-link" href={`/submissions/${submission.id}`}>
            Retry
          </Link>
        </div>
      ) : null}

      <div className="case-grid">
        <div className="case-main">
          <Panel title="Extracted fields">
            <dl className="kv two-col">
              {CENTRE_FIELDS.map(([key, label]) => (
                <div key={key}>
                  <dt>{label}</dt>
                  <dd>{formatValue(extraction[key])}</dd>
                </div>
              ))}
            </dl>
            <h3 className="subhead">Address</h3>
            <dl className="kv two-col">
              {ADDRESS_FIELDS.map(([key, label]) => (
                <div key={key}>
                  <dt>{label}</dt>
                  <dd>
                    {formatValue(
                      key === "post_office"
                        ? address.post_office || address.post_office_name
                        : address[key],
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </Panel>

          <Panel title="Evidence">
            <AttachmentGrid items={attachments} />
            {submission.raw_ocr ? (
              <details className="ocr">
                <summary>OCR text</summary>
                <pre>{submission.raw_ocr}</pre>
              </details>
            ) : null}
          </Panel>
        </div>

        <aside className="case-side">
          <Panel title="Capture">
            <dl className="kv">
              <div>
                <dt>Message ID</dt>
                <dd className="mono">{submission.message_id}</dd>
              </div>
              <div>
                <dt>Sender</dt>
                <dd className="mono">{submission.sender_phone}</dd>
              </div>
              <div>
                <dt>Captured</dt>
                <dd>{formatDateTime(submission.captured_at)}</dd>
              </div>
              <div>
                <dt>Received</dt>
                <dd>{formatDateTime(submission.received_at)}</dd>
              </div>
              <div>
                <dt>Location</dt>
                <dd>
                  {submission.location
                    ? `${submission.location.latitude}, ${submission.location.longitude}`
                    : "Not shared"}
                </dd>
              </div>
            </dl>
          </Panel>

          <Panel title="Quality">
            <h3 className="subhead">Missing fields</h3>
            <p className="body-text">
              {submission.missing_fields.length
                ? submission.missing_fields.join(", ")
                : "None"}
            </p>
            <h3 className="subhead">Warnings</h3>
            {submission.warnings.length ? (
              <ul className="plain-list">
                {submission.warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            ) : (
              <p className="muted">No warnings.</p>
            )}
            <h3 className="subhead">Automatic clean-up</h3>
            {submission.auto_fixes.length ? (
              <ul className="plain-list">
                {submission.auto_fixes.map((fix) => (
                  <li key={fix}>{fix}</li>
                ))}
              </ul>
            ) : (
              <p className="muted">No automatic changes.</p>
            )}
          </Panel>
        </aside>
      </div>
    </>
  );
}
