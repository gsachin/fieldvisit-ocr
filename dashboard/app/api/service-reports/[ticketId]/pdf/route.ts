import { fetchServiceReportFile } from "@/infrastructure/api";
import { getSession } from "@/infrastructure/auth";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ ticketId: string }> },
) {
  const session = await getSession();
  if (!session) {
    return new Response("Unauthorized", { status: 401 });
  }
  const { ticketId } = await params;
  try {
    const upstream = await fetchServiceReportFile(
      `/v1/tickets/${ticketId}/service-report/pdf`,
    );
    return new Response(upstream.body, {
      status: 200,
      headers: {
        "Content-Type":
          upstream.headers.get("content-type") ?? "application/pdf",
        "Content-Disposition":
          upstream.headers.get("content-disposition") ?? "attachment",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Service report PDF not available.", { status: 404 });
  }
}
