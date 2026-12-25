# Rust backend API — authentication and permissions

`backend/` is a small Axum service that is independent of the Firebase AI
Logic path. This page covers how it is reached from the Studio and how it is
protected.

## What it exposes

| Route | Auth | Purpose |
| --- | --- | --- |
| `GET /health` | none | Liveness: `{"status":"ok","service":"xfree-studio-api","version":"0.1.0"}` |
| `GET /v1/agents` | Bearer | The registered agent (`utility-agent`) and its skills. |
| `POST /v1/tasks` | Bearer | Runs one tool task: `{"input": "...", "tool": "word_count"}`. |
| `GET /v1/tasks/{id}` | Bearer | Reads a task by id. |
| `POST /experimental/mcp` | Bearer | JSON-RPC demonstration (not a conformant MCP server). |
| `POST /experimental/a2a` | none | Returns 501; not implemented. |

## Authentication

- Set `XFREE_API_TOKEN` to a random secret of at least 24 characters before
  starting the service. With no token (or a shorter one) the process exits and
  does not serve an unauthenticated API.
- Every `/v1` route and `/experimental/mcp` is wrapped in one middleware that
  requires `Authorization: Bearer <token>`. A missing header is `401
  {"error":"unauthorized"}`; a wrong token is `401 {"error":"invalid_token"}`.
  The comparison is constant-time.
- `CORS_ORIGIN` (default `http://localhost:5173`) controls the allowed origin;
  `Authorization` and `Content-Type` are the allowed headers.
- **Rotation:** set `XFREE_API_TOKEN_PREVIOUS` to the old token (also ≥ 24
  characters). Both tokens are accepted until clients move over; remove the
  variable and restart to finish the rotation. Both are compared in constant
  time.
- **Rate limit:** 120 requests per minute per token, fixed window. Over the
  limit the API answers `429 {"error":"rate_limited"}` with `Retry-After: 60`.
- **Audit log:** every authenticated request logs one line with a hash of the
  token (never the token), method, path and status. Rejected requests log a
  warning with the reason (`invalid token`, `rate limit`).

```bash
export XFREE_API_TOKEN="$(openssl rand -hex 24)"
cargo run --manifest-path backend/Cargo.toml -p xfree-studio-api
curl -s http://127.0.0.1:8080/health
curl -s -H "Authorization: Bearer $XFREE_API_TOKEN" http://127.0.0.1:8080/v1/agents
curl -s -H "Authorization: Bearer $XFREE_API_TOKEN" -H 'Content-Type: application/json' \
  -d '{"input":"one two three","tool":"word_count"}' http://127.0.0.1:8080/v1/tasks
```

## Permissions

Requests that pass authentication are evaluated by `xf-policy::evaluate(risk,
true)`:

| Tool risk | Decision | Result on `POST /v1/tasks` |
| --- | --- | --- |
| Read-only (`echo`, `word_count`, `word_frequency`) | `Allow` | 201 with the task |
| Mutating | `RequireApproval` | `403 {"error":"approval_required"}` — no approval flow is exposed |
| Privileged | `Deny` | `403 {"error":"permission_denied"}` |

No tool in `xf-tools` is mutating or privileged today; the policy path is
tested in `xf-policy` and in the API crate's unit tests.

## In the Studio

The **Rust backend (optional)** panel in the Projects workspace takes a base
URL (empty means same origin; Vite proxies `/v1` and `/health` to
`127.0.0.1:8080` in development) and the API token. The token is held in
component state only: it is never bundled, never written to localStorage and
never sent anywhere except the URL you type. "Check health" needs no token;
"List agents" and "Run tool" send the bearer header.

## Limits

- The backend keeps tasks in memory (max 1,000) and has no persistence.
- The token is a single shared secret; there are no per-user identities or
  scopes yet.
- The backend is not deployed with the static site. It is a local service.
