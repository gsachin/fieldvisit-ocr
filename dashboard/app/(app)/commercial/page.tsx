import Link from "next/link";

import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusPill } from "@/components/StatusPill";
import { apiGet } from "@/infrastructure/api";
import { APPROVER_ROLES, requireRole } from "@/infrastructure/auth";
import { relativeAge } from "@/lib/format";
import type { CommercialRegisterList } from "@/domain/types";

const QUOTE_STATUSES = ["all", "draft", "issued", "accepted", "rejected", "expired"] as const;
const PO_STATUSES = ["all", "draft", "approved", "rejected"] as const;

type QuoteStatus = (typeof QUOTE_STATUSES)[number];
type PoStatus = (typeof PO_STATUSES)[number];

function formatPaise(paise: number): string {
  return (paise / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export const dynamic = "force-dynamic";

export default async function CommercialRegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; po_status?: string; cursor?: string }>;
}) {
  const session = await requireRole(APPROVER_ROLES);
  const params = await searchParams;
  const status: QuoteStatus = QUOTE_STATUSES.includes(params.status as QuoteStatus)
    ? (params.status as QuoteStatus)
    : "all";
  const poStatus: PoStatus = PO_STATUSES.includes(params.po_status as PoStatus)
    ? (params.po_status as PoStatus)
    : "all";
  const cursor = params.cursor ?? "";

  const query = new URLSearchParams({ limit: "50" });
  if (status !== "all") query.set("status", status);
  if (poStatus !== "all") query.set("po_status", poStatus);
  if (cursor) query.set("cursor", cursor);

  let data: CommercialRegisterList | null = null;
  let error: string | null = null;
  try {
    data = await apiGet<CommercialRegisterList>(
      `/v1/commercial/register?${query.toString()}`,
      session.phone,
    );
  } catch (err) {
    error =
      err instanceof Error ? err.message : "The commercial register could not load.";
  }

  const items = data?.items ?? [];
  const filterHref = (nextStatus: QuoteStatus, nextPo: PoStatus) => {
    const next = new URLSearchParams();
    if (nextStatus !== "all") next.set("status", nextStatus);
    if (nextPo !== "all") next.set("po_status", nextPo);
    const suffix = next.toString();
    return suffix ? `/commercial?${suffix}` : "/commercial";
  };

  return (
    <>
      <PageHeader
        title="Commercial register"
        subtitle="Quotations, customer POs and conversion across your scope."
        meta={
          <>
            <span>{items.length}</span>
            <span className="meta-label">{status.replaceAll("_", " ")}</span>
          </>
        }
      />

      <div className="queue-toolbar">
        <Link className="inline-link" href="/commercial/finance-export">
          Finance export →
        </Link>
        <Link className="inline-link" href="/commercial/approvals">
          Approval inbox →
        </Link>
        <div className="filters" aria-label="Filter quotations by status">
          {QUOTE_STATUSES.map((entry) => (
            <Link
              key={entry}
              href={filterHref(entry, poStatus)}
              aria-current={entry === status ? "page" : undefined}
            >
              {entry === "all" ? "All quotes" : entry.replaceAll("_", " ")}
            </Link>
          ))}
        </div>
        <div className="filters" aria-label="Filter by purchase order status">
          {PO_STATUSES.map((entry) => (
            <Link
              key={entry}
              href={filterHref(status, entry)}
              aria-current={entry === poStatus ? "page" : undefined}
            >
              {entry === "all" ? "Any PO" : `PO ${entry}`}
            </Link>
          ))}
        </div>
      </div>

      {error ? (
        <div className="banner banner-error" role="alert">
          {error}{" "}
          <Link className="inline-link" href="/commercial">
            Retry
          </Link>
        </div>
      ) : null}

      {!error && items.length === 0 ? (
        <div className="queue">
          <EmptyState
            title="No quotations match"
            body="Quotations created from service tickets appear here with their purchase-order conversion status."
          />
        </div>
      ) : null}

      {items.length > 0 ? (
        <div className="queue">
          <div className="queue-head" aria-hidden="true">
            <span>Quotation</span>
            <span>Centre / ticket</span>
            <span>Value</span>
            <span>PO</span>
            <span>Status</span>
            <span />
          </div>
          {items.map((item) => (
            <Link
              key={item.id}
              href={`/tickets/${item.ticket_id}`}
              className="queue-row"
            >
              <span className="queue-kind ticket-code">
                {item.number ?? "Draft"}
                <span className="queue-sub">PDF {item.pdf_status.replaceAll("_", " ")}</span>
              </span>
              <span className="queue-centre">
                <span className="queue-title">{item.centre_name ?? "Centre"}</span>
                <span className="queue-sub">
                  {item.ticket_code ?? "Ticket"} · {relativeAge(item.created_at)}
                </span>
              </span>
              <span className="queue-person">
                ₹{formatPaise(item.total_paise)}
                <span className="queue-sub">incl. tax ₹{formatPaise(item.tax_paise)}</span>
              </span>
              <span className="queue-age">
                {item.po_number ?? "—"}
                <span className="queue-sub">
                  {item.po_status ? item.po_status.replaceAll("_", " ") : "no PO"}
                  {item.mismatch_paise ? ` · Δ ₹${formatPaise(Math.abs(item.mismatch_paise))}` : ""}
                </span>
              </span>
              <span className="queue-status">
                <StatusPill status={item.status} />
              </span>
              <span className="queue-chev" aria-hidden="true">
                ›
              </span>
            </Link>
          ))}
        </div>
      ) : null}

      {data?.next_cursor ? (
        <div className="queue-toolbar">
          <Link
            className="inline-link"
            href={`${filterHref(status, poStatus)}${filterHref(status, poStatus).includes("?") ? "&" : "?"}cursor=${encodeURIComponent(data.next_cursor)}`}
          >
            Next page →
          </Link>
        </div>
      ) : null}
    </>
  );
}
