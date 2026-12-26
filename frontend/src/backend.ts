// Client for the optional local Rust backend (backend/crates/api).
//
// The API requires `Authorization: Bearer <token>` on every /v1 route; /health
// is open. The token is entered by the user at runtime and is kept only in
// component state — it is never bundled, never written to localStorage and
// never sent anywhere except the configured backend URL.
//
// In development Vite proxies /v1 and /health to http://127.0.0.1:8080
// (see vite.config.ts). In production the base URL must point at the backend
// you run yourself.

export type BackendConfig = { baseUrl: string; token: string };

export type BackendHealth = { status: string; service: string; version: string };

export type BackendAgent = { id: string; name: string; skills: string[] };

export type BackendTask = {
  id: string;
  agent_id: string;
  tool: string;
  state: string;
  input: string;
  output: string | null;
  error: string | null;
  created_at: string;
  updated_at: string;
};

export class BackendError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
    this.name = 'BackendError';
  }
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Trims whitespace and trailing slashes; an empty string means same-origin. */
export function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

export function backendUrl(baseUrl: string, path: string): string {
  const base = normalizeBaseUrl(baseUrl);
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  try {
    const value: unknown = await response.json();
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function toError(status: number, body: Record<string, unknown>): BackendError {
  const code = typeof body.error === 'string' ? body.error : `http_${status}`;
  const message = typeof body.message === 'string'
    ? body.message
    : status === 401
      ? 'The backend rejected the token. Check XFREE_API_TOKEN on the server and the token you entered.'
      : status === 403
        ? 'The backend denied this operation by policy.'
        : `The backend answered with status ${status}.`;
  return new BackendError(status, code, message);
}

export async function fetchBackendHealth(baseUrl: string, fetchImpl: FetchLike = fetch): Promise<BackendHealth> {
  let response: Response;
  try {
    response = await fetchImpl(backendUrl(baseUrl, '/health'), { method: 'GET' });
  } catch {
    throw new BackendError(0, 'unreachable', 'Could not reach the backend. Is it running, and is the URL correct?');
  }
  const body = await readJson(response);
  if (!response.ok) throw toError(response.status, body);
  return { status: String(body.status ?? ''), service: String(body.service ?? ''), version: String(body.version ?? '') };
}

export async function fetchBackendAgents(config: BackendConfig, fetchImpl: FetchLike = fetch): Promise<BackendAgent[]> {
  let response: Response;
  try {
    response = await fetchImpl(backendUrl(config.baseUrl, '/v1/agents'), {
      method: 'GET',
      headers: { Authorization: `Bearer ${config.token}` },
    });
  } catch {
    throw new BackendError(0, 'unreachable', 'Could not reach the backend. Is it running, and is the URL correct?');
  }
  const body = await readJson(response);
  if (!response.ok) throw toError(response.status, body);
  const agents = Array.isArray(body.agents) ? body.agents : [];
  return agents.map((agent) => {
    const record = agent as Record<string, unknown>;
    return {
      id: String(record.id ?? ''),
      name: String(record.name ?? ''),
      skills: Array.isArray(record.skills) ? record.skills.map(String) : [],
    };
  });
}

export async function runBackendTask(
  config: BackendConfig,
  request: { input: string; tool?: string },
  fetchImpl: FetchLike = fetch,
): Promise<BackendTask> {
  let response: Response;
  try {
    response = await fetchImpl(backendUrl(config.baseUrl, '/v1/tasks'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: request.input, tool: request.tool ?? 'word_count' }),
    });
  } catch {
    throw new BackendError(0, 'unreachable', 'Could not reach the backend. Is it running, and is the URL correct?');
  }
  const body = await readJson(response);
  if (!response.ok) throw toError(response.status, body);
  return {
    id: String(body.id ?? ''),
    agent_id: String(body.agent_id ?? ''),
    tool: String(body.tool ?? ''),
    state: String(body.state ?? ''),
    input: String(body.input ?? ''),
    output: typeof body.output === 'string' ? body.output : null,
    error: typeof body.error === 'string' ? body.error : null,
    created_at: String(body.created_at ?? ''),
    updated_at: String(body.updated_at ?? ''),
  };
}
