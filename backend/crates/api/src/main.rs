use axum::{
    Json, Router,
    extract::{DefaultBodyLimit, Path, Request, State},
    http::{HeaderValue, Method, StatusCode, header},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{get, post},
};
use serde::Deserialize;
use serde_json::{Value, json};
use std::{collections::HashMap, env, net::SocketAddr, sync::Arc};
use tokio::sync::RwLock;
use tower_http::{cors::CorsLayer, trace::TraceLayer};
use uuid::Uuid;
use xf_agent_core::{AgentTask, TaskState};
use xf_policy::{Decision, evaluate};

const MAX_IN_MEMORY_TASKS: usize = 1_000;

#[derive(Clone)]
struct AppState {
    tasks: Arc<RwLock<HashMap<Uuid, AgentTask>>>,
    /// Shared bearer token required by every /v1 and /experimental route.
    api_token: Arc<String>,
}

/// Minimum length accepted for XFREE_API_TOKEN. A short token is refused at startup.
const MIN_API_TOKEN_LEN: usize = 24;

/// Compares two byte strings without short-circuiting on the first difference.
fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut diff = 0u8;
    for (left, right) in a.iter().zip(b.iter()) {
        diff |= left ^ right;
    }
    diff == 0
}

/// Extracts the token from an `Authorization: Bearer <token>` header value.
fn bearer_token(header_value: &str) -> Option<&str> {
    let value = header_value.trim();
    let (scheme, token) = value.split_once(' ')?;
    if !scheme.eq_ignore_ascii_case("bearer") {
        return None;
    }
    let token = token.trim();
    (!token.is_empty()).then_some(token)
}

/// Authentication gate for the permission-controlled API. Runs before every
/// protected handler; a missing or wrong token is 401 and the handler never runs.
async fn require_token(State(state): State<AppState>, request: Request, next: Next) -> Response {
    let supplied = request
        .headers()
        .get(header::AUTHORIZATION)
        .and_then(|value| value.to_str().ok())
        .and_then(bearer_token);
    match supplied {
        Some(token) if constant_time_eq(token.as_bytes(), state.api_token.as_bytes()) => {
            next.run(request).await
        }
        Some(_) => (
            StatusCode::UNAUTHORIZED,
            Json(json!({"error":"invalid_token","message":"The bearer token was not accepted."})),
        )
            .into_response(),
        None => (
            StatusCode::UNAUTHORIZED,
            Json(json!({"error":"unauthorized","message":"Send Authorization: Bearer <token>."})),
        )
            .into_response(),
    }
}
#[derive(Deserialize)]
struct CreateTask {
    input: String,
    tool: Option<String>,
    agent_id: Option<String>,
}
#[derive(Deserialize)]
struct RpcRequest {
    jsonrpc: String,
    id: Option<Value>,
    method: String,
    params: Option<Value>,
}

async fn health() -> Json<Value> {
    Json(json!({"status":"ok","service":"xfree-studio-api","version":"0.1.0"}))
}
async fn agents() -> Json<Value> {
    Json(json!({"agents":[{
        "id":"utility-agent",
        "name":"Utility Agent",
        "skills":["echo","word_count","word_frequency"]
    }]}))
}

async fn create_task(
    State(state): State<AppState>,
    Json(req): Json<CreateTask>,
) -> Result<(StatusCode, Json<AgentTask>), (StatusCode, Json<Value>)> {
    if req.input.len() > 32_768 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({"error":"input_too_long"})),
        ));
    }
    let agent_id = req.agent_id.unwrap_or_else(|| "utility-agent".to_string());
    if agent_id != "utility-agent" {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({"error":"unknown_agent"})),
        ));
    }
    let tool = req.tool.unwrap_or_else(|| "word_count".into());
    let risk = xf_tools::risk(&tool)
        .ok_or((StatusCode::NOT_FOUND, Json(json!({"error":"unknown_tool"}))))?;
    // The request already passed bearer-token authentication, so the policy is
    // evaluated as an authenticated call. Read-only tools are allowed; a
    // mutating tool needs explicit approval (not granted by this endpoint) and
    // a privileged tool is denied outright.
    match evaluate(risk, true) {
        Decision::Allow => {}
        Decision::RequireApproval => {
            return Err((
                StatusCode::FORBIDDEN,
                Json(
                    json!({"error":"approval_required","message":"This tool needs explicit human approval and is not enabled on this endpoint."}),
                ),
            ));
        }
        Decision::Deny => {
            return Err((
                StatusCode::FORBIDDEN,
                Json(json!({"error":"permission_denied"})),
            ));
        }
    }
    let mut task = AgentTask::new(agent_id, tool.clone(), req.input.clone());
    task.transition(TaskState::Working).map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"error":e.to_string()})),
        )
    })?;
    let input = json!({"text":req.input});
    task.finish(
        xf_tools::execute(&tool, &input)
            .map(|v| v.to_string())
            .map_err(|e| e.to_string()),
    )
    .map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"error":e.to_string()})),
        )
    })?;
    let mut tasks = state.tasks.write().await;
    if tasks.len() >= MAX_IN_MEMORY_TASKS {
        return Err((
            StatusCode::SERVICE_UNAVAILABLE,
            Json(
                json!({"error":"task_store_full","message":"The development task store is full; restart the service to clear it."}),
            ),
        ));
    }
    tasks.insert(task.id, task.clone());
    Ok((StatusCode::CREATED, Json(task)))
}

async fn get_task(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<Json<AgentTask>, StatusCode> {
    state
        .tasks
        .read()
        .await
        .get(&id)
        .cloned()
        .map(Json)
        .ok_or(StatusCode::NOT_FOUND)
}

// Demonstration JSON-RPC only: not a standards-conformant MCP Streamable HTTP implementation.
async fn mcp_demo(Json(req): Json<RpcRequest>) -> Json<Value> {
    let id = req.id.unwrap_or(Value::Null);
    if req.jsonrpc != "2.0" {
        return Json(
            json!({"jsonrpc":"2.0","id":id,"error":{"code":-32600,"message":"Invalid request"}}),
        );
    }
    let result = match req.method.as_str() {
        "ping" => Ok(json!({})),
        "tools/list" => Ok(json!({"tools":xf_tools::manifest()})),
        "tools/call" => {
            let p = req.params.unwrap_or(Value::Null);
            let name = p.get("name").and_then(Value::as_str).unwrap_or("");
            let args = p.get("arguments").cloned().unwrap_or(json!({}));
            match xf_tools::risk(name) {
                None => Err(json!({"code":-32602,"message":"Unknown tool"})),
                Some(risk) if evaluate(risk, false) != Decision::Allow => {
                    Err(json!({"code":-32603,"message":"Tool denied by policy"}))
                }
                Some(_) => match xf_tools::execute(name, &args) {
                    Ok(out) => Ok(json!({"content":[{"type":"text","text":out.to_string()}]})),
                    Err(e) => {
                        Ok(json!({"isError":true,"content":[{"type":"text","text":e.to_string()}]}))
                    }
                },
            }
        }
        _ => Err(json!({"code":-32601,"message":"Method not found"})),
    };
    Json(match result {
        Ok(v) => json!({"jsonrpc":"2.0","id":id,"result":v}),
        Err(e) => json!({"jsonrpc":"2.0","id":id,"error":e}),
    })
}
async fn a2a_not_implemented() -> (StatusCode, Json<Value>) {
    (
        StatusCode::NOT_IMPLEMENTED,
        Json(json!({
            "error":"a2a_not_implemented",
            "message":"Official A2A protocol and security conformance are not implemented."
        })),
    )
}

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()),
        )
        .init();
    let origin: HeaderValue = env::var("CORS_ORIGIN")
        .unwrap_or_else(|_| "http://localhost:5173".into())
        .parse()
        .expect("Invalid CORS_ORIGIN");
    let cors = CorsLayer::new()
        .allow_origin(origin)
        .allow_methods([Method::GET, Method::POST])
        .allow_headers([header::CONTENT_TYPE, header::AUTHORIZATION]);
    let api_token = env::var("XFREE_API_TOKEN").unwrap_or_default();
    if api_token.trim().len() < MIN_API_TOKEN_LEN {
        eprintln!(
            "XFREE_API_TOKEN must be set to a random secret of at least {MIN_API_TOKEN_LEN} characters; refusing to start an unauthenticated API."
        );
        std::process::exit(1);
    }
    let state = AppState {
        tasks: Arc::new(RwLock::new(HashMap::new())),
        api_token: Arc::new(api_token.trim().to_string()),
    };
    // Everything under /v1 and the experimental MCP endpoint requires the bearer token.
    let protected = Router::new()
        .route("/v1/agents", get(agents))
        .route("/v1/tasks", post(create_task))
        .route("/v1/tasks/{id}", get(get_task))
        .route("/experimental/mcp", post(mcp_demo))
        .layer(middleware::from_fn_with_state(state.clone(), require_token));
    let app = Router::<AppState>::new()
        .route("/health", get(health))
        .route("/experimental/a2a", post(a2a_not_implemented))
        .merge(protected)
        .layer(DefaultBodyLimit::max(33_000))
        .layer(cors)
        .layer(TraceLayer::new_for_http())
        .with_state(state);
    let addr: SocketAddr = env::var("BIND_ADDR")
        .unwrap_or_else(|_| "127.0.0.1:8080".into())
        .parse()
        .expect("Invalid BIND_ADDR");
    tracing::info!(%addr,"starting Xfree Studio development API");
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("bind failed");
    axum::serve(listener, app).await.expect("server failed");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn constant_time_eq_matches_only_identical_bytes() {
        assert!(constant_time_eq(b"secret-token", b"secret-token"));
        assert!(!constant_time_eq(b"secret-token", b"secret-tokeN"));
        assert!(!constant_time_eq(b"secret-token", b"secret"));
        assert!(constant_time_eq(b"", b""));
    }

    #[test]
    fn bearer_token_accepts_only_the_bearer_scheme() {
        assert_eq!(bearer_token("Bearer abc123"), Some("abc123"));
        assert_eq!(bearer_token("bearer abc123"), Some("abc123"));
        assert_eq!(bearer_token("  Bearer   abc123  "), Some("abc123"));
        assert_eq!(bearer_token("Basic abc123"), None);
        assert_eq!(bearer_token("Bearer "), None);
        assert_eq!(bearer_token(""), None);
        assert_eq!(bearer_token("abc123"), None);
    }

    #[test]
    fn authenticated_calls_allow_read_only_tools_and_require_approval_for_mutating() {
        use xf_policy::{Decision, Risk, evaluate};
        assert_eq!(evaluate(Risk::ReadOnly, true), Decision::Allow);
        assert_eq!(evaluate(Risk::Mutating, true), Decision::RequireApproval);
        assert_eq!(evaluate(Risk::Privileged, true), Decision::Deny);
    }
}
