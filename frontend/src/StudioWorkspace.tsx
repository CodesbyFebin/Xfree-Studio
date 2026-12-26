import { useEffect, useMemo, useRef, useState } from 'react';
import type { User, ConfirmationResult } from 'firebase/auth';
import { firebaseEnabled, watchUser, login, logout, emailLogin, sendPhoneCode, uploadProject, downloadProjects } from './firebase';
import { ArrowRight, Code2, Download, FileCode2, FolderOpen, Play, Save, ShieldAlert, Sparkles, Workflow } from 'lucide-react';
import { exportProject, generateProject, generateSpec, listProjects, previewHtml, saveProject, type StudioProject } from './studio';
import { currentCloudModel, generateAIStarter, generateBuildBrief, generateBuildBriefOnDevice, probeLocalEngines, userFacingAIError, type AIChoice, type InferenceSource } from './ai';
import type { RoutingTrace } from './privacy';
import { approveProject, isProjectApproved, reviewProject } from './projectSafety';
import { VaultError, decryptVault, deleteVault, encryptVault, loadVault, saveVault, vaultSummary, type VaultEnvelope } from './vault';
import { BackendError, fetchBackendAgents, fetchBackendHealth, runBackendTask } from './backend';
import { DEFAULT_ONNX_MODEL, ONNX_MODELS, deleteModel, getDevicePreference, installModel, modelEligibility, modelInstalled, modelSpec, onnxCapability, recoverInterruptedInstalls, resolveOnnxDevice, setDevicePreference, verifyModelIntegrity, type DevicePreference, type IntegrityReport, type OnnxDevice } from './onnxEngine';
import { cloudAIEnabled, getCloudPolicy, refreshRemotePolicy, starterGenerationEnabled, subscribeCloudPolicy } from './remoteConfig';

export function StudioWorkspace({ initialPrompt }: { initialPrompt?: string }) {
  const [prompt, setPrompt] = useState(initialPrompt || 'A minimal developer portfolio with a clear call to action');
  const [project, setProject] = useState<StudioProject | null>(() => listProjects()[0] || null);
  const [file, setFile] = useState('index.html');
  const [tab, setTab] = useState<'code' | 'spec' | 'preview' | 'review'>('code');
  const [message, setMessage] = useState('');
  const [user, setUser] = useState<User | null>(null);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [smsCode, setSmsCode] = useState('');
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);
  const [aiPrompt, setAiPrompt] = useState(initialPrompt || 'Help me define the smallest useful first version of this project.');
  const [aiMode, setAiMode] = useState<AIChoice>('Hybrid');
  const [aiCloudConsent, setAiCloudConsent] = useState(false);
  const [starterCloudConsent, setStarterCloudConsent] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiReply, setAiReply] = useState('');
  const [aiSource, setAiSource] = useState<InferenceSource | null>(null);
  const [aiTrace, setAiTrace] = useState<RoutingTrace | null>(null);
  const [aiError, setAiError] = useState('');
  const [vaultInfo, setVaultInfo] = useState<VaultEnvelope | null>(() => loadVault());
  const [vaultPass, setVaultPass] = useState('');
  const [vaultDays, setVaultDays] = useState('0');
  const [vaultBusy, setVaultBusy] = useState(false);
  const [vaultMessage, setVaultMessage] = useState('');
  const [backendUrl, setBackendUrl] = useState('');
  const [backendToken, setBackendToken] = useState('');
  const [backendBusy, setBackendBusy] = useState(false);
  const [backendMessage, setBackendMessage] = useState('');
  const [backendOutput, setBackendOutput] = useState('');
  const [backendTool, setBackendTool] = useState('word_count');
  const [backendInput, setBackendInput] = useState('one two three');
  const [localEngines, setLocalEngines] = useState('Checking local engines…');
  const [onnxModel, setOnnxModel] = useState(DEFAULT_ONNX_MODEL);
  const [onnxInstalled, setOnnxInstalled] = useState<string[]>([]);
  const [onnxState, setOnnxState] = useState<'checking' | 'not-installed' | 'installed' | 'unsupported'>('checking');
  const [onnxProgress, setOnnxProgress] = useState('');
  const [onnxBusy, setOnnxBusy] = useState(false);
  const [onnxMessage, setOnnxMessage] = useState('');
  const [onnxIntegrity, setOnnxIntegrity] = useState<IntegrityReport | null>(null);
  const [onnxDevice, setOnnxDevice] = useState<OnnxDevice | null>(null);
  const [onnxPref, setOnnxPref] = useState<DevicePreference>(() => getDevicePreference());
  const [onnxRecovered, setOnnxRecovered] = useState(0);
  const [aiStreaming, setAiStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const [policy, setPolicy] = useState(() => getCloudPolicy());
  const [policyBusy, setPolicyBusy] = useState(false);
  useEffect(() => watchUser(setUser), []);
  useEffect(() => subscribeCloudPolicy(setPolicy), []);
  const refreshLocalEngines = () => probeLocalEngines().then((statuses) => {
    setLocalEngines(statuses.map((status) => `${status.id}: ${status.state}`).join(' · '));
  }).catch(() => setLocalEngines('Local engine probe failed.'));
  useEffect(() => {
    let active = true;
    void probeLocalEngines().then((statuses) => {
      if (active) setLocalEngines(statuses.map((status) => `${status.id}: ${status.state}`).join(' · '));
    }).catch(() => { if (active) setLocalEngines('Local engine probe failed.'); });
    void (async () => {
      if (!onnxCapability().wasm) { if (active) setOnnxState('unsupported'); return; }
      const cleaned = await recoverInterruptedInstalls();
      const device = await resolveOnnxDevice();
      const installed: string[] = [];
      for (const model of ONNX_MODELS) if (await modelInstalled(model.id)) installed.push(model.id);
      if (!active) return;
      setOnnxRecovered(cleaned.length);
      setOnnxDevice(device);
      setOnnxInstalled(installed);
      setOnnxState(installed.length ? 'installed' : 'not-installed');
    })().catch(() => { if (active) setOnnxState('not-installed'); });
    return () => { active = false; };
  }, []);
  async function refreshOnnxInstalled() {
    const installed: string[] = [];
    for (const model of ONNX_MODELS) if (await modelInstalled(model.id)) installed.push(model.id);
    setOnnxInstalled(installed);
    setOnnxState(installed.length ? 'installed' : 'not-installed');
    return installed;
  }
  async function downloadOnnxModel() {
    setOnnxBusy(true); setOnnxMessage(''); setOnnxProgress('Starting model download…'); setOnnxIntegrity(null);
    try {
      const result = await installModel({ modelId: onnxModel, onProgress: (fraction, label) => setOnnxProgress(`${Math.round(fraction * 100)}% · ${label}`) });
      setOnnxIntegrity(result.integrity);
      setOnnxMessage(`Model installed on the ${result.device} backend and verified (${result.integrity.checked} files match the pinned SHA-256). It is cached on this device and can run offline.`);
      await refreshOnnxInstalled();
      await refreshLocalEngines();
    } catch (error) {
      setOnnxIntegrity(null);
      setOnnxMessage('Model download failed: ' + (error instanceof Error ? error.message : String(error)));
      await refreshOnnxInstalled().catch(() => undefined);
    } finally { setOnnxBusy(false); setOnnxProgress(''); }
  }
  async function verifyOnnxModel() {
    setOnnxBusy(true);
    try {
      const report = await verifyModelIntegrity(onnxModel);
      setOnnxIntegrity(report);
      setOnnxMessage(report.ok ? `Integrity OK: ${report.checked} cached files match the pinned SHA-256.` : `Integrity problem: ${[...report.missing, ...report.mismatched].join(', ')}`);
    } finally { setOnnxBusy(false); }
  }
  async function removeOnnxModel() {
    setOnnxBusy(true);
    try { await deleteModel(onnxModel); setOnnxIntegrity(null); await refreshOnnxInstalled(); setOnnxMessage('Model removed from this browser cache.'); await refreshLocalEngines(); }
    finally { setOnnxBusy(false); }
  }
  function cancelOnDeviceRun() { abortRef.current?.abort(); }
  async function backendAction(action: () => Promise<string>) {
    if (backendBusy) return;
    setBackendBusy(true);
    try { setBackendOutput(await action()); setBackendMessage(''); }
    catch (error) { setBackendMessage(error instanceof BackendError ? error.message : 'The backend request failed.'); }
    finally { setBackendBusy(false); }
  }
  const checkBackend = () => backendAction(async () => {
    const health = await fetchBackendHealth(backendUrl);
    return `${health.service} ${health.version} · status ${health.status}`;
  });
  const listBackendAgents = () => backendAction(async () => {
    const agents = await fetchBackendAgents({ baseUrl: backendUrl, token: backendToken });
    return agents.map(agent => `${agent.id} · ${agent.name} · skills: ${agent.skills.join(', ')}`).join('\n') || 'No agents reported.';
  });
  const runBackendTool = () => backendAction(async () => {
    const task = await runBackendTask({ baseUrl: backendUrl, token: backendToken }, { input: backendInput, tool: backendTool });
    return `${task.state} · ${task.tool} · ${task.output ?? task.error ?? ''}`;
  });
  async function storeInVault() {
    if (vaultBusy) return;
    const projects = listProjects();
    if (!projects.length) { setVaultMessage('Save a project in this browser first.'); return; }
    if (vaultPass.length < 8) { setVaultMessage('Use a passphrase of at least 8 characters.'); return; }
    setVaultBusy(true);
    try {
      const days = Number(vaultDays) || 0;
      const envelope = await encryptVault(JSON.stringify({ schema: 'xfree-vault-projects/v1', projects }), vaultPass, { retentionDays: days > 0 ? days : null });
      saveVault(envelope);
      setVaultInfo(envelope);
      setVaultPass('');
      setVaultMessage('Encrypted ' + projects.length + ' project(s) with AES-256-GCM and stored the vault in this browser. The passphrase is not stored.');
    } catch (error) {
      setVaultMessage(error instanceof VaultError ? error.message : 'Could not encrypt the vault.');
    } finally { setVaultBusy(false); }
  }
  async function unlockVault() {
    if (vaultBusy) return;
    const envelope = vaultInfo;
    if (!envelope) { setVaultMessage('No vault stored in this browser.'); return; }
    setVaultBusy(true);
    try {
      const plaintext = await decryptVault(envelope, vaultPass);
      const parsed = JSON.parse(plaintext) as { projects?: unknown };
      const projects = Array.isArray(parsed.projects) ? parsed.projects as Parameters<typeof saveProject>[0][] : [];
      for (const item of projects) if (item && typeof item.name === 'string' && Array.isArray(item.files)) saveProject(item);
      setVaultPass('');
      if (projects[0]) { setProject(projects[0]); setFile('index.html'); }
      setVaultMessage('Vault decrypted. ' + projects.length + ' project(s) restored to the local workspace.');
    } catch (error) {
      setVaultMessage(error instanceof VaultError ? error.message : 'Could not decrypt the vault.');
    } finally { setVaultBusy(false); }
  }
  function wipeVault() {
    deleteVault();
    setVaultInfo(null);
    setVaultPass('');
    setVaultMessage('Vault deleted from this browser.');
  }
  async function retryPolicy() {
    setPolicyBusy(true);
    try {
      const next = await refreshRemotePolicy();
      setPolicy(next);
      setMessage(next.source === 'remote' ? 'Remote Config policy confirmed.' : 'Remote Config policy could not be confirmed; cloud AI stays closed.');
    } finally { setPolicyBusy(false); }
  }
  async function cloudAction(action: () => Promise<void>) {
    setBusy(true);
    try { await action(); } catch (e) { setMessage(e instanceof Error ? e.message : 'Cloud action failed'); }
    finally { setBusy(false); }
  }
  const selected = project?.files.find(x => x.path === file);
  const review = useMemo(() => (project ? reviewProject(project) : null), [project]);
  const spec = useMemo(() => { try { return generateSpec(prompt); } catch { return null; } }, [prompt]);
  function generate() {
    try {
      const next = generateProject(prompt);
      setProject(next); setFile('index.html'); setTab('code'); setMessage('Starter created locally. Review and edit the generated files.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Generation failed'); }
  }
  async function askGemini() {
    if (!aiPrompt.trim() || aiBusy) return;
    const promptForRequest = aiPrompt.trim();
    const cloudConsent = aiCloudConsent;
    setAiCloudConsent(false);
    setAiBusy(true); setAiReply(''); setAiSource(null); setAiTrace(null); setAiError('');
    const waitTimer = window.setTimeout(() => {
      setMessage('Still waiting after 20 seconds. The request is still running; do not submit it again yet. Check App Check, model availability, and network access.');
    }, 20_000);
    try {
      const controller = new AbortController();
      abortRef.current = controller;
      const response = aiMode === 'On-device'
        ? await generateBuildBriefOnDevice(promptForRequest, undefined, cloudConsent ? 'PUBLIC' : 'LOCAL_ONLY', {
            signal: controller.signal,
            onToken: (chunk) => { setAiStreaming(true); setAiReply((previous) => previous + chunk); },
          })
        : await generateBuildBrief(promptForRequest, aiMode, undefined, cloudConsent ? 'PUBLIC' : 'LOCAL_ONLY');
      setAiReply(response.text); setAiSource(response.source); setAiTrace(response.trace);
      setMessage(`AI request completed · ${response.source === 'on_device' ? 'Gemini Nano on-device' : 'Firebase AI Logic cloud'} · ${response.trace.latencyMs ?? '—'} ms`);
    } catch (error) {
      console.error('AI request failed:', error);
      setAiError(userFacingAIError(error));
    } finally {
      window.clearTimeout(waitTimer);
      setAiStreaming(false);
      abortRef.current = null;
      setAiBusy(false);
    }
  }
  async function generateWithGemini() {
    if (!prompt.trim() || aiBusy) return;
    const allowCloud = starterCloudConsent;
    setStarterCloudConsent(false);
    setAiBusy(true); setAiError(''); setAiSource(null); setAiTrace(null);
    try {
      const result = await generateAIStarter(prompt, aiMode, allowCloud);
      setProject(result.project); setFile('index.html'); setTab('code'); setAiSource(result.source); setAiTrace(result.trace);
      setMessage(`Gemini starter generated · ${result.source === 'on_device' ? 'Gemini Nano on-device' : 'Firebase AI Logic cloud'} · ${result.trace.latencyMs} ms. Review every file before use.`);
    } catch (error) { setAiError(userFacingAIError(error)); }
    finally { setAiBusy(false); }
  }
  function edit(content: string) {
    if (!project) return;
    setProject({ ...project, files: project.files.map(f => f.path === file ? { ...f, content } : f) });
  }
  function save() {
    if (!project) return;
    try { saveProject(project); setMessage('Saved in this browser. Export a copy for backup.'); }
    catch { setMessage('Browser storage unavailable. Export the project instead.'); }
  }
  return <section className="studio-shell" aria-label="AI development workspace">
    <div className="studio-heading"><div><div className="eyebrow">XFREESTUDIO / BUILDER</div><h2>Agentic <em>Workspace.</em></h2><p>Plan with Gemini, then inspect and edit a local template starter. AI planning and file generation are separate actions.</p></div><span className="studio-pill">GEMINI + LOCAL WORKSPACE</span></div>
      <section className="studio-ai-copilot" aria-labelledby="studio-ai-title">
        <div className="studio-ai-head"><span className="studio-ai-icon"><Sparkles size={18}/></span><div><span className="eyebrow">FIREBASE AI LOGIC · GEMINI</span><h3 id="studio-ai-title">Project Brief Copilot</h3><p>Get an outcome, MVP, build sequence, and risks from Firebase AI Logic with an explicit privacy gate.</p></div><span className="studio-ai-model">{currentCloudModel().toUpperCase()}</span></div>
        <label className="studio-ai-label" htmlFor="studio-ai-prompt">What do you want to plan?</label>
        <textarea id="studio-ai-prompt" value={aiPrompt} maxLength={3000} onChange={event => setAiPrompt(event.target.value)} placeholder="Describe the user, problem, and constraints…" />
        <div className="studio-ai-controls"><label>Inference mode<select value={aiMode} onChange={event => { setAiMode(event.target.value as AIChoice); setAiSource(null); }}><option value="On-device">On-device only</option><option value="Hybrid">Auto · hybrid, local first</option><option value="Cloud">Cloud only · Firebase AI Logic</option></select></label><button type="button" onClick={askGemini} disabled={aiBusy || !aiPrompt.trim() || (aiMode === 'Cloud' && !cloudAIEnabled())}><Sparkles size={16}/>{aiBusy ? (aiStreaming ? 'Generating…' : 'Asking Gemini…') : 'Generate project brief'}</button>{aiBusy && aiMode === 'On-device' && <button type="button" onClick={cancelOnDeviceRun}>Cancel</button>}</div>
        <label className="studio-ai-consent"><input type="checkbox" checked={aiCloudConsent} disabled={aiBusy} onChange={event => setAiCloudConsent(event.target.checked)} /> Allow this prompt to use Firebase AI Logic cloud if the selected mode needs it.</label>
        <p className="studio-ai-disclosure">{aiMode === 'Cloud' && !aiCloudConsent ? 'Cloud needs your consent for this prompt. No model request will be sent.' : !aiCloudConsent ? 'LOCAL_ONLY privacy gate: no cloud request or fallback is allowed until you check the box. Local mode requires supported Gemini Nano.' : aiMode === 'On-device' ? 'Local-only mode never uses cloud, even when consent is checked.' : aiMode === 'Hybrid' ? 'Hybrid prefers Gemini Nano and may send this prompt to Firebase AI Logic cloud when needed.' : 'Cloud mode sends this prompt to Firebase AI Logic.'}</p>
        <div className={'policy-strip ' + (policy.cloudAIEnabled ? 'policy-open' : 'policy-closed')} role="status"><span className="policy-dot" aria-hidden="true"/><span><strong>Cloud policy: {policy.cloudAIEnabled ? 'allowed' : 'closed'}</strong> · {policy.reason}{policy.confirmedAt ? ' Confirmed ' + new Date(policy.confirmedAt).toLocaleTimeString() + '.' : ''}</span><button type="button" disabled={policyBusy} onClick={retryPolicy}>{policyBusy ? 'Checking policy…' : 'Retry policy'}</button></div>
        <p className="local-engine-line" role="status">Local engines · {localEngines}. On-device mode prefers the direct Chrome Prompt API when this browser exposes it, then the Firebase on-device path. Nothing here contacts the network.</p>
        {aiBusy && <p className="studio-ai-status" role="status">Waiting for Firebase AI Logic response…</p>}
        {aiError && <p className="studio-ai-error" role="alert">{aiError}</p>}
        {aiReply && <div className="studio-ai-response" aria-live="polite"><div><strong>Gemini response</strong><span>{aiSource === 'on_device' ? 'Gemini Nano · on-device' : 'Firebase AI Logic · cloud'} · {aiTrace?.latencyMs ?? '—'} ms</span></div><pre>{aiReply}</pre></div>}
        {aiReply && aiTrace && <details className="studio-ai-trace"><summary>Privacy routing trace</summary><pre>{JSON.stringify(aiTrace, null, 2)}</pre></details>}
      </section>
      <div className="prompt-bar"><details className="cloud-panel onnx-panel"><summary><strong>Local ONNX models</strong><span>{onnxInstalled.length ? onnxInstalled.length + ' installed · cached on this device' : onnxState === 'unsupported' ? 'not supported in this browser' : 'none installed'}</span></summary><div className="vault-controls"><label>Model<select aria-label="ONNX model" value={onnxModel} onChange={e => { setOnnxModel(e.target.value); setOnnxIntegrity(null); setOnnxMessage(''); }}>{ONNX_MODELS.map(model => <option key={model.id} value={model.id}>{model.label} · {model.approxSizeMb} MB · {model.license}</option>)}</select></label><button type="button" disabled={onnxBusy || onnxState === 'unsupported' || onnxInstalled.includes(onnxModel) || !modelEligibility(modelSpec(onnxModel) ?? ONNX_MODELS[0], onnxDevice, onnxCapability().memoryGb).eligible} onClick={() => void downloadOnnxModel()}>{onnxBusy ? 'Working…' : `Download model (≈${(modelSpec(onnxModel)?.approxSizeMb ?? 0)} MB)`}</button><label>Device<select aria-label="ONNX device" value={onnxPref} onChange={async e => { const next = e.target.value as DevicePreference; setDevicePreference(next); setOnnxPref(next); setOnnxDevice(await resolveOnnxDevice()); }}><option value="auto">Auto (WebGPU when a real adapter exists)</option><option value="wasm">WASM CPU</option></select></label><button type="button" disabled={onnxBusy || !onnxInstalled.includes(onnxModel)} onClick={() => void verifyOnnxModel()}>Verify integrity</button><button type="button" disabled={onnxBusy || !onnxInstalled.includes(onnxModel)} onClick={() => void removeOnnxModel()}>Delete model</button></div>{onnxProgress && <p className="vault-message" role="status">{onnxProgress}</p>}{onnxMessage && <p className="vault-message" role="status">{onnxMessage}</p>}{onnxRecovered > 0 && <p className="vault-message" role="status">Cleaned up {onnxRecovered} interrupted model install(s) from a previous session.</p>}{!modelEligibility(modelSpec(onnxModel) ?? ONNX_MODELS[0], onnxDevice, onnxCapability().memoryGb).eligible && <p className="vault-message" role="alert">Not available on this device: {modelEligibility(modelSpec(onnxModel) ?? ONNX_MODELS[0], onnxDevice, onnxCapability().memoryGb).reason}</p>}{onnxIntegrity && <p className="vault-message" role="status">Integrity: {onnxIntegrity.ok ? 'ok' : 'failed'} · {onnxIntegrity.checked} files checked{onnxIntegrity.missing.length ? ' · missing ' + onnxIntegrity.missing.join(', ') : ''}{onnxIntegrity.mismatched.length ? ' · mismatch ' + onnxIntegrity.mismatched.join(', ') : ''}</p>}<small className="vault-note">{modelSpec(onnxModel)?.label}: {modelSpec(onnxModel)?.role}. Revision <code>{modelSpec(onnxModel)?.revision.slice(0, 12)}</code> · {modelSpec(onnxModel)?.license}. Runs in this browser on ONNX Runtime Web (WebGPU when an adapter exists, else WASM) with no network after installation. The model is downloaded only when you click Download; cached files are re-hashed against pinned SHA-256 values. On-device mode prefers the Prompt API, then the best installed ONNX model, then Firebase&apos;s on-device path.</small></details><details className="cloud-panel backend-panel"><summary><strong>Rust backend (optional)</strong><span>{backendToken ? 'token set for this page only' : 'not connected'}</span></summary><div className="vault-controls"><label>Backend URL<input aria-label="Backend URL" value={backendUrl} onChange={e => setBackendUrl(e.target.value)} placeholder="(empty = same origin, /v1)" /></label><label>API token<input aria-label="Backend API token" type="password" autoComplete="off" value={backendToken} onChange={e => setBackendToken(e.target.value)} placeholder="XFREE_API_TOKEN" /></label><button type="button" disabled={backendBusy} onClick={() => void checkBackend()}>Check health</button><button type="button" disabled={backendBusy || !backendToken} onClick={() => void listBackendAgents()}>List agents</button></div><div className="vault-controls"><label>Tool<select aria-label="Backend tool" value={backendTool} onChange={e => setBackendTool(e.target.value)}><option value="word_count">word_count</option><option value="word_frequency">word_frequency</option><option value="echo">echo</option></select></label><label>Input<input aria-label="Backend task input" value={backendInput} onChange={e => setBackendInput(e.target.value)} /></label><button type="button" disabled={backendBusy || !backendToken || !backendInput} onClick={() => void runBackendTool()}>Run tool</button></div>{backendMessage && <p className="vault-message" role="alert">{backendMessage}</p>}{backendOutput && <pre className="backend-output" role="status">{backendOutput}</pre>}<small className="vault-note">The Rust API (backend/crates/api) requires <code>Authorization: Bearer &lt;XFREE_API_TOKEN&gt;</code> on /v1 routes and allows read-only tools only. The token stays in this page&apos;s memory and is never stored or bundled.</small></details><details className="cloud-panel vault-panel"><summary><strong>Encrypted local vault</strong><span>{vaultSummary(vaultInfo)}</span></summary><div className="vault-controls"><label>Vault passphrase<input type="password" autoComplete="off" aria-label="Vault passphrase" value={vaultPass} onChange={e => setVaultPass(e.target.value)} placeholder="At least 8 characters" /></label><label>Retention<select aria-label="Vault retention" value={vaultDays} onChange={e => setVaultDays(e.target.value)}><option value="0">No expiry</option><option value="7">Expire after 7 days</option><option value="30">Expire after 30 days</option><option value="90">Expire after 90 days</option></select></label><button type="button" disabled={vaultBusy || !vaultPass} onClick={() => void storeInVault()}>{vaultBusy ? 'Working…' : 'Encrypt saved projects'}</button><button type="button" disabled={vaultBusy || !vaultInfo || !vaultPass} onClick={() => void unlockVault()}>Unlock &amp; restore</button><button type="button" disabled={vaultBusy || !vaultInfo} onClick={wipeVault}>Delete vault</button></div>{vaultMessage && <p className="vault-message" role="status">{vaultMessage}</p>}<small className="vault-note">AES-256-GCM with a PBKDF2-SHA-256 key derived from your passphrase. The passphrase is never stored; a wrong passphrase or any changed byte fails decryption. This protects the vault at rest in this browser only.</small></details><details className="cloud-panel"><summary><strong>Firebase Cloud Projects</strong><span>{!firebaseEnabled ? 'Not configured — local only' : user ? 'Signed in: ' + (user.email || 'Google account') : 'Sign in to sync'}</span></summary><div className="cloud-controls">{firebaseEnabled && <button type="button" disabled={busy} onClick={() => cloudAction(user ? logout : login)}>{user ? 'Sign out' : 'Sign in with Google'}</button>}{firebaseEnabled && !user && <div className="firebase-auth-options"><label>Email<input aria-label="Firebase email" type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password<input aria-label="Firebase password" type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label><button type="button" disabled={busy || !email || password.length < 6} onClick={()=>cloudAction(()=>emailLogin(email,password))}>Email sign in</button><button type="button" disabled={busy || !email || password.length < 6} onClick={()=>cloudAction(()=>emailLogin(email,password,true))}>Create account</button><label>Phone (E.164)<input aria-label="Phone number" type="tel" placeholder="+919876543210" value={phone} onChange={e=>setPhone(e.target.value)}/></label><div id="firebase-phone-recaptcha"/><button type="button" disabled={busy || !/^\+[1-9]\d{7,14}$/.test(phone)} onClick={()=>cloudAction(async()=>{setConfirmation(await sendPhoneCode(phone,'firebase-phone-recaptcha'));setMessage('Verification code sent if the phone number is eligible.');})}>Send SMS code</button>{confirmation && <><label>SMS code<input aria-label="SMS verification code" inputMode="numeric" value={smsCode} onChange={e=>setSmsCode(e.target.value)}/></label><button type="button" disabled={busy || !smsCode} onClick={()=>cloudAction(async()=>{await confirmation.confirm(smsCode);setConfirmation(null);setSmsCode('');})}>Verify phone</button></>}</div>}{user && <><button type="button" disabled={busy || !project} onClick={() => cloudAction(async () => { if (project) { await uploadProject(user, project); setMessage('Saved privately to Firestore.'); } })}>Save to cloud</button><button type="button" disabled={busy} onClick={() => cloudAction(async () => { const items = await downloadProjects(user); if (items[0]) { setProject(items[0]); setFile('index.html'); setMessage('Latest cloud project loaded.'); } else setMessage('No cloud projects yet.'); })}>Load latest</button></>}</div></details><label htmlFor="studio-prompt">Describe your application</label><div className="prompt-controls"><input id="studio-prompt" value={prompt} maxLength={1200} onChange={e => setPrompt(e.target.value)} placeholder="Describe the app to scaffold..." /><button type="button" onClick={generate}><Sparkles size={17}/> Local template</button><button type="button" onClick={generateWithGemini} disabled={aiBusy || !prompt.trim() || !starterGenerationEnabled() || (aiMode === 'Cloud' && !cloudAIEnabled())}><Sparkles size={17}/>{aiBusy ? 'Generating…' : 'Generate with Gemini'}</button></div><label className="studio-ai-consent"><input type="checkbox" checked={starterCloudConsent} disabled={aiBusy} onChange={event => setStarterCloudConsent(event.target.checked)} /> Allow this project description to be sent to Firebase AI Logic cloud if the selected mode requires it.</label><small>After Studio loads, deterministic local template generation, editing, preview, and export work if the connection drops. Gemini generation uses Firebase AI Logic, separate per-prompt cloud consent, and the selected inference mode. Review generated code before running or deploying. {starterGenerationEnabled() ? 'Remote Config: starter generation enabled.' : 'Remote Config: starter generation paused.'}</small></div>
      {aiSource && aiTrace && !aiReply && <div className="studio-ai-response" role="status"><div><strong>AI starter inference</strong><span>{aiSource === 'on_device' ? 'Gemini Nano · on-device' : 'Firebase AI Logic · cloud'} · {aiTrace.latencyMs} ms</span></div><details className="studio-ai-trace"><summary>Routing receipt</summary><pre>{JSON.stringify(aiTrace, null, 2)}</pre></details></div>}
    <div className="workspace-grid">
      <aside className="workspace-sidebar"><strong><FolderOpen size={17}/> Project files</strong>{project ? project.files.map(f => <button type="button" key={f.path} className={'file-item ' + (file === f.path ? 'active' : '')} onClick={() => { setFile(f.path); setTab('code'); }}><FileCode2 size={15}/>{f.path}</button>) : <p>Create a starter to begin.</p>}
      <div className="workspace-actions"><button type="button" disabled={!project} onClick={save}><Save size={15}/> Save</button><button type="button" disabled={!project || !review || !isProjectApproved(review)} onClick={() => { if (!project) return; const outcome = exportProject(project); setMessage(outcome.exported ? 'Exported. Keep the review findings with the project.' : outcome.reason === 'blocked' ? 'Export blocked: a blocking finding is listed in the Review tab.' : 'Export needs explicit approval in the Review tab first.'); }}><Download size={15}/> Export JSON</button></div></aside>
      <div className="workspace-main">
        <div className="workspace-tabs"><button type="button" aria-pressed={tab === 'code'} className={tab === 'code' ? 'active' : ''} onClick={() => setTab('code')}><Code2 size={15}/> Code</button><button type="button" aria-pressed={tab === 'spec'} className={tab === 'spec' ? 'active' : ''} onClick={() => setTab('spec')}><Workflow size={15}/> Spec</button><button type="button" aria-pressed={tab === 'preview'} className={tab === 'preview' ? 'active' : ''} onClick={() => setTab('preview')}><Play size={15}/> Preview</button><button type="button" aria-pressed={tab === 'review'} className={tab === 'review' ? 'active' : ''} onClick={() => setTab('review')}><ShieldAlert size={15}/> Review{review?.requiresApproval && !isProjectApproved(review) ? ' ·' : ''}</button></div>
        {tab === 'code' && <div className="editor-area"><div className="editor-caption">{selected?.path || 'No file selected'} · Editable source</div><textarea spellCheck={false} aria-label="Source code editor" value={selected?.content || ''} onChange={e => edit(e.target.value)} disabled={!selected} /></div>}
        {tab === 'spec' && <div className="spec-area">{spec && Object.entries(spec).map(([name, items]) => <div key={name}><h3>{name}</h3>{items.map(item => <p key={item}><ArrowRight size={13}/>{item}</p>)}</div>)}</div>}
        {tab === 'review' && <div className="review-area" aria-live="polite">
          {!review ? <p>Generate a project first.</p> : <>
            <p className="review-summary">{review.findings.length === 0 ? 'No findings: no service worker and no flagged patterns in the generated files.' : review.findings.length + ' finding(s). ' + (review.allowed ? (review.requiresApproval ? 'Warnings need your approval before export.' : 'Nothing blocks export.') : 'Blocking findings prevent export.')}</p>
            <ul className="review-list">{review.findings.map((finding, index) => <li key={finding.rule + index} className={'finding finding-' + finding.severity}><strong>{finding.file}</strong><span>{finding.rule} · {finding.severity}</span><small>{finding.detail}</small></li>)}</ul>
            {review.requiresApproval && (isProjectApproved(review)
              ? <p className="review-approved" role="status">Approved for export at fingerprint {review.fingerprint}. Editing any file revokes this approval.</p>
              : <button type="button" className="review-approve" onClick={() => { approveProject(review); setMessage('Export approved for this exact file content.'); }}>Approve this exact content for export</button>)}
            <small className="review-note">The preview runs in a sandboxed iframe with no network access. A service worker cannot install there; it only runs if you host the exported project over HTTPS.</small>
          </>}
        </div>}
        {tab === 'preview' && <div className="preview-area">{project ? <iframe title="Generated app preview" sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={previewHtml(project)} /> : <p>Generate a project first.</p>}<small>Isolated preview blocks network requests, same-origin access, forms, and popups. Service workers cannot install inside this iframe; serve exported PWA files over HTTPS to verify installability.</small></div>}
      </div>
    </div>
    <p role="status" className="workspace-message">{message}</p>
  </section>;
}
