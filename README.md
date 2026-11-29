# Xfree Studio

Turn a rough software idea into a focused build brief, then scaffold, edit, and preview a starter project. The AI assistant uses Firebase AI Logic with explicit local, hybrid, and cloud modes. Cloud processing is denied until the user opts in for that prompt.

> **Status:** Hackathon prototype. The latest frontend build is deployed on Firebase Hosting. A Cloud-only request to Firebase AI Logic's `gemini-3.5-flash-lite` completed successfully and the UI showed its `in_cloud` source in 2.936 seconds. Gemini Nano/on-device inference is not yet verified. Cloud processing is opt-in for each prompt; consent defaults off.

## Architecture

- `frontend/` — React + Vite static frontend; current public Firebase Hosting URL is `https://xfree-studio.web.app`
- `backend/` — Rust workspace: Axum API, agent-task core, policy guard and deterministic tools
- `deploy/` — container-host configuration for `api.xfree.in`, Caddy TLS
- `docs/` — hosting architecture and implementation roadmap

## #BuildHybridAI 2026

Xfree Studio turns a short product idea into an MVP build brief. The web app uses Firebase AI Logic with an explicit privacy gate: prompts default to `LOCAL_ONLY`, and each prompt needs user consent before any cloud processing or fallback. It supports three user-selectable modes—on-device-only, hybrid, and cloud-only—and reports the actual inference source and routing trace after a successful response. App Check protects AI Logic requests; Firebase Auth and owner-only Firestore project sync remain optional. The Know Your Agent page is a deterministic concept demo with an explainable score and optional owner-only, append-only Firestore history; its simulated signals do not establish real agent identity.

Web on-device inference requires Firebase JS SDK 12.5.0+ and desktop Chrome 139+. The first local request may require enabling Chrome's Prompt API and downloading the model. Configure the Firebase project before expecting runtime AI responses. See [Firebase setup](docs/FIREBASE-SETUP.md) and the [Devpost submission/demo draft](docs/HACKATHON-SUBMISSION.md).

## Demo

- **Live Firebase Hosting:** [xfree-studio.web.app](https://xfree-studio.web.app)
- **Source:** public [GitHub repository](https://github.com/CodesbyFebin/Xfree-Studio), Apache-2.0. Current `main` includes the Nano gesture fix (PR #19), Flash-Lite cloud model (PR #20), and classified provider errors with manual retry messaging (PR #21). Verify and Security checks passed, and the current build is deployed.
- **AI evidence:** A consented Cloud-only request on the live build returned generated text with the SDK-reported source `in_cloud` in 2.936 seconds. Earlier `gemini-3.8-flash` requests timed out; this Cloud success verifies the lighter model path. No on-device Gemini Nano response has been observed. A demo video must show actual inference sources rather than infer them from the selected mode.
- **Video:** The final under-three-minute demo has not been recorded or published. Follow [the implementation plan](docs/IMPLEMENTATION-BUILD-PLAN.md) and only show inference paths that succeed in a real session.

## Project readiness

- [Implementation build plan](docs/IMPLEMENTATION-BUILD-PLAN.md) — phased path from repository checks to a verified Devpost submission.
- [Repository audit](AUDIT.md) — what this branch verifies and what still needs live evidence.

## Local development

Requires Rust toolchain and Node.js 22+.

```bash
cd backend && cargo test --workspace && cargo run -p xfree-studio-api
cd frontend && npm ci && npm run dev
```

## Other deployment notes

The hackathon demo runs on Firebase Hosting. Hostinger and the separate Rust API are optional deployment paths for other environments; they are not part of the Firebase AI Logic demo. See [Hostinger deployment notes](docs/HOSTINGER.md) and [architecture](docs/ARCHITECTURE.md) if you need those alternatives.

## Baseline quality gates

```bash
cargo fmt --manifest-path backend/Cargo.toml --all -- --check
cargo clippy --manifest-path backend/Cargo.toml --workspace --all-targets -- -D warnings
cargo test --manifest-path backend/Cargo.toml --workspace
cd frontend && npm ci && npm test && npm run build
```

Design source: the Xfree Studio Ω blueprint and Hostinger deployment notes. Existing `CodesbyFebin/xfree` remains a separate site.

## Security note

Use development-only interfaces until production gates pass. Never store provider API keys in `VITE_*` variables.


## v1 workspace preview branch

The `feat/v1-agentic-workspace` branch introduces local spec-driven scaffolding, editable files, browser preview and a Rust deterministic multi-agent planning crate. These are incremental foundations, **not** a complete AI coding agent or interoperable A2A/MCP implementation. See [v1 implementation plan](docs/V1-IMPLEMENTATION.md).


Cloud project sync accepts up to 10 files with safe relative paths; the current starter template creates five. Firestore rules enforce the same file and content constraints and keep the project's creation timestamp stable.

The development API stores at most 1,000 tasks in memory and rejects new tasks when full; restarting clears the store. It still has no authentication or rate limiting. Do not expose it to untrusted users until the production safeguards listed above are implemented.

## Website content and routes

The frontend build statically renders the homepage and 19 focused product, feature, privacy, and guide pages. It also generates `sitemap.xml`, `robots.txt`, and `llms.txt`. The article pages describe current product behavior and limits; they do not promise search rankings. The `/studio` route remains the interactive workspace.
