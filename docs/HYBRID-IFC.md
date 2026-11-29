# Hybrid IFC MVP

The existing React/Vite frontend is retained. The Firebase dependency declares ^12.5.0; installed version and real hardware availability must be checked before demo. See [Firebase web hybrid setup](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started).

Inputs default to LOCAL_ONLY. Explicit, per-request PUBLIC consent permits cloud inference; heuristic detection can restrict it again. INTERNAL and TAINTED are denied cloud access. The fixed Workflow Lab pipeline uses the join helper to propagate restrictions. An editable DAG is not implemented. Private inference uses ONLY_ON_DEVICE and never retries in cloud. Hybrid always requests PREFER_ON_DEVICE for both direct and multi-step prompts; complexity is shown in the trace but does not silently change the selected mode. Cloud-only is available only when explicitly selected and consented. Trace source is read from the SDK response, not inferred from the requested mode.

Scope: the build-brief inference path only. This is not a system-wide IFC guarantee. Browser extensions, other app surfaces, storage, telemetry and SDK behavior require separate review. The Workflow Lab includes a public-only IndexedDB queue and deterministic local word-count tool. Queued jobs require a fresh explicit consent and a manual retry after reconnect; they are never sent automatically on an online event. Recovery is at-least-once; recovered jobs run inference only. No declassification, editable workflow canvas, model-generated tool calls, private retry queue, grounding freshness contract or external fallback is implemented.

## Acceptance checks (not yet executed)

- Build: `cd frontend && npm ci && npm run build`.
- Private input online: actual on_device response; inspect network payloads.
- Private input with local model unavailable: error, no cloud request containing prompt.
- PUBLIC direct and multi-step Hybrid inputs: both request PREFER_ON_DEVICE; inspect the actual source.
- PUBLIC input containing fake SSN: local-only override.
- Private input must not populate the project workspace.
- Confirm configured cloud model is available in Firebase project.

## Workflow Lab checks (not yet executed)

- Open AI or Automation tab; run private and public inputs.
- Disconnect before running a public multi-step input; verify queue persists after reload.
- Reconnect, explicitly consent again, and manually retry; verify actual cloud response and queue removal.
- Verify restricted input never enters queue.
- Verify word-count receipt matches actual output.
- Test multiple tabs and interrupted recovery before claiming reliable exactly-once behavior.
