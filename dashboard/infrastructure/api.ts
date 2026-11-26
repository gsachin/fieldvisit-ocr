const API_BASE_URL = process.env.API_BASE_URL ?? "http://127.0.0.1:8010";
const SERVICE_API_KEY = process.env.SERVICE_API_KEY ?? "";

export class ApiError extends Error {
  status: number;
  code: string;
  fields: { field: string; message: string }[];

  constructor(
    message: string,
    status: number,
    code = "API_ERROR",
    fields: { field: string; message: string }[] = [],
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  try {
    const body = (await response.json()) as {
      detail?: string;
      code?: string;
      fields?: { field: string; message: string }[];
    };
    return new ApiError(
      body.detail ?? `Request failed with status ${response.status}.`,
      response.status,
      body.code ?? "API_ERROR",
      body.fields ?? [],
    );
  } catch {
    return new ApiError(
      `Request failed with status ${response.status}.`,
      response.status,
    );
  }
}

function headers(actorPhone?: string, json = false): HeadersInit {
  const result: Record<string, string> = {
    Accept: "application/json",
    "X-Service-Key": SERVICE_API_KEY,
  };
  if (actorPhone) result["X-Actor-Phone"] = actorPhone;
  if (json) result["Content-Type"] = "application/json";
  return result;
}

async function request<T>(
  path: string,
  init: RequestInit,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      "The API could not be reached. Check that the backend is running.",
      0,
      "NETWORK_ERROR",
    );
  }
  if (!response.ok) throw await toApiError(response);
  return (await response.json()) as T;
}

export function apiGet<T>(path: string, actorPhone?: string): Promise<T> {
  return request<T>(path, { method: "GET", headers: headers(actorPhone) });
}

export function apiPost<T>(
  path: string,
  body: unknown,
  actorPhone?: string,
  idempotencyKey?: string,
): Promise<T> {
  const extra: Record<string, string> = {};
  if (idempotencyKey) extra["Idempotency-Key"] = idempotencyKey;
  return request<T>(path, {
    method: "POST",
    headers: { ...headers(actorPhone, true), ...extra },
    body: JSON.stringify(body),
  });
}

export async function fetchAttachmentContent(id: string): Promise<Response> {
  const response = await fetch(`${API_BASE_URL}/v1/attachments/${id}/content`, {
    headers: { "X-Service-Key": SERVICE_API_KEY },
    cache: "no-store",
  });
  if (!response.ok) throw await toApiError(response);
  return response;
}
