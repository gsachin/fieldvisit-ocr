import { fetchBinaryFile } from "@/infrastructure/api";
import { getSession } from "@/infrastructure/auth";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) {
    return new Response("Unauthorized", { status: 401 });
  }
  const { id } = await params;
  try {
    const upstream = await fetchBinaryFile(
      `/v1/materials/${id}/image`,
      session.phone,
    );
    const headers = new Headers();
    headers.set(
      "Content-Type",
      upstream.headers.get("content-type") ?? "application/octet-stream",
    );
    // The master page must show an upload immediately; the API's 5-minute
    // private cache is for field clients, not this admin thumbnail proxy.
    headers.set("Cache-Control", "private, no-store");
    const etag = upstream.headers.get("etag");
    if (etag) headers.set("ETag", etag);
    headers.set("X-Content-Type-Options", "nosniff");
    return new Response(upstream.body, { status: 200, headers });
  } catch {
    return new Response("Material image not found.", { status: 404 });
  }
}
