/**
 * A refusal from the API. The server answers every refusal as `application/problem+json` with a stable `code`,
 * which is what the console words its messages on; `detail` is English for a log and is never shown.
 */
export class ApiProblem extends Error {
  readonly status: number;
  readonly code: string;
  readonly detail: string | undefined;
  readonly requestId: string | undefined;
  /** Seconds the server asked the console to wait, from its `Retry-After` header. `undefined` when it named none. */
  readonly retryAfterS: number | undefined;
  /** The problem document's other members (`fields`, `offered`, `most` …), as the server sent them. */
  readonly extra: Readonly<Record<string, unknown>>;

  constructor(status: number, code: string, more: {
    detail?: string; requestId?: string; retryAfterS?: number; extra?: Record<string, unknown>;
  } = {}) {
    super(`${status} ${code}`);
    this.name = "ApiProblem";
    this.status = status;
    this.code = code;
    this.detail = more.detail;
    this.requestId = more.requestId;
    this.retryAfterS = more.retryAfterS;
    this.extra = more.extra ?? {};
  }
}

/**
 * The server could not be reached at all: no answer, so nothing is known. NEVER READ AS AN EMPTY ANSWER: a list
 * that failed to load is not a list of none.
 */
export class Unreachable extends Error {
  constructor(cause?: unknown) {
    super("the server could not be reached", { cause });
    this.name = "Unreachable";
  }
}

const PROBLEM = "application/problem+json";
const KNOWN = new Set(["type", "title", "status", "code", "detail", "request_id"]);

function seconds(value: string | null): number | undefined {
  if (value === null || !/^\d+$/.test(value.trim())) return undefined;
  return Number(value.trim());
}

/** The problem a refused response carries. A refusal that is not a problem document is named by its status. */
export async function problemOf(response: Response): Promise<ApiProblem> {
  const retryAfterS = seconds(response.headers.get("retry-after"));
  const type = (response.headers.get("content-type") ?? "").split(";")[0]?.trim().toLowerCase();
  if (type === PROBLEM) {
    try {
      const body: unknown = await response.json();
      if (typeof body === "object" && body !== null && typeof (body as { code?: unknown }).code === "string") {
        const doc = body as Record<string, unknown>;
        const extra: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(doc)) if (!KNOWN.has(key)) extra[key] = value;
        return new ApiProblem(response.status, doc.code as string, {
          detail: typeof doc.detail === "string" ? doc.detail : undefined,
          requestId: typeof doc.request_id === "string" ? doc.request_id : undefined,
          retryAfterS,
          extra,
        });
      }
    } catch {
      // not JSON after all: named by its status below
    }
  }
  return new ApiProblem(response.status, `http_${response.status}`, {
    requestId: response.headers.get("x-request-id") ?? undefined,
    retryAfterS,
  });
}
