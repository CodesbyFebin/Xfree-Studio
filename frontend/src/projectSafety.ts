// Export safety review for generated starter projects.
//
// `reviewProject()` inspects every file of a project before it is exported or
// treated as runnable. Findings are advisory text plus two gates:
//   - severity 'block'  -> the project cannot be exported at all
//   - requiresApproval  -> export needs an explicit approval bound to the
//                          exact file contents being exported
// The content fingerprint is a change detector (FNV-1a over canonical file
// text), not a cryptographic hash: it only binds an approval to what the user
// reviewed, so editing any file invalidates the approval.

import type { StudioProject } from './studio';

export type FindingSeverity = 'info' | 'warn' | 'block';

export type ExportFinding = {
  rule: string;
  severity: FindingSeverity;
  file: string;
  detail: string;
};

export type ExportReview = {
  allowed: boolean;
  requiresApproval: boolean;
  findings: ExportFinding[];
  fingerprint: string;
};

type Rule = { rule: string; severity: FindingSeverity; pattern: RegExp; detail: string };

const CODE_RULES: Rule[] = [
  { rule: 'dynamic-code', severity: 'block', pattern: /\beval\s*\(|\bnew\s+Function\s*\(|\bnew\s+AsyncFunction\s*\(/, detail: 'Dynamic code execution (eval / new Function) is not allowed in an exported starter.' },
  { rule: 'remote-import-scripts', severity: 'block', pattern: /importScripts\s*\(\s*['"`]https?:/i, detail: 'A service worker may not import remote scripts.' },
  { rule: 'external-resource', severity: 'warn', pattern: /\b(?:src|href)\s*=\s*["']https?:\/\//i, detail: 'Loads a resource from another origin. The preview blocks this; a real deployment would contact that host.' },
  { rule: 'network-request', severity: 'warn', pattern: /\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\s*\(|navigator\.sendBeacon\s*\(/, detail: 'Makes a network request. The preview blocks all connections (connect-src none).' },
  { rule: 'remote-url', severity: 'warn', pattern: /https?:\/\/[^\s'"`)]+/i, detail: 'Contains an absolute URL. Check where it points before publishing.' },
  { rule: 'service-worker-register', severity: 'warn', pattern: /serviceWorker\s*\.\s*register\s*\(/, detail: 'Registers a service worker. It cannot run in the sandboxed preview and needs HTTPS when served.' },
  { rule: 'wildcard-postmessage', severity: 'warn', pattern: /postMessage\s*\([^)]*['"`]\*['"`]/, detail: 'Posts a message to any origin (targetOrigin "*").' },
  { rule: 'document-write', severity: 'warn', pattern: /document\s*\.\s*write\s*\(/, detail: 'document.write can inject markup after load.' },
  { rule: 'inline-handler', severity: 'warn', pattern: /<[^>]+\son[a-z]+\s*=\s*["'][^"']+["']/i, detail: 'Uses an inline event handler attribute. The preview CSP allows it, but it is easy to miss when reviewing.' },
  { rule: 'iframe-or-popup', severity: 'warn', pattern: /<iframe\b|\bwindow\s*\.\s*open\s*\(/, detail: 'Opens a frame or a popup window.' },
];

const SERVICE_WORKER_RULES: Rule[] = [
  { rule: 'sw-eval', severity: 'block', pattern: /\beval\s*\(|\bnew\s+Function\s*\(/, detail: 'A service worker may not evaluate dynamic code.' },
  { rule: 'sw-remote-fetch', severity: 'warn', pattern: /fetch\s*\(\s*['"`]https?:|https?:\/\/[^\s'"`)]+/i, detail: 'The service worker refers to another origin. Review what it fetches or caches.' },
  { rule: 'sw-cache-put-anything', severity: 'warn', pattern: /caches\s*\.\s*open|self\s*\.\s*skipWaiting|caches\s*\.\s*keys\s*\(\)[\s\S]{0,80}caches\s*\.\s*delete/, detail: 'The service worker installs a cache or takes over clients. Read the whole file before approving.' },
];

function fingerprintOf(project: StudioProject): string {
  const canonical = [...project.files]
    .sort((a, b) => a.path.localeCompare(b.path))
    .map((file) => `${file.path}\u0000${file.content}`)
    .join('\u0001');
  let hash = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i += 1) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `${hash.toString(16).padStart(8, '0')}-${canonical.length.toString(16)}`;
}

function scan(file: string, content: string, rules: Rule[]): ExportFinding[] {
  const findings: ExportFinding[] = [];
  for (const rule of rules) {
    if (rule.pattern.test(content)) findings.push({ rule: rule.rule, severity: rule.severity, file, detail: rule.detail });
  }
  return findings;
}

export function reviewProject(project: StudioProject): ExportReview {
  const findings: ExportFinding[] = [];
  const hasServiceWorker = project.files.some((file) => file.path === 'service-worker.js' || file.path === 'sw.js');
  const hasManifest = project.files.some((file) => file.path === 'manifest.webmanifest');

  for (const file of project.files) {
    const rules = file.path.endsWith('.md') || file.path.endsWith('.json') ? [] : CODE_RULES;
    findings.push(...scan(file.path, file.content, rules));
    if (file.path === 'service-worker.js' || file.path === 'sw.js') {
      findings.push(...scan(file.path, file.content, SERVICE_WORKER_RULES));
    }
  }

  if (hasServiceWorker) {
    findings.unshift({
      rule: 'service-worker-present',
      severity: 'warn',
      file: 'service-worker.js',
      detail: 'This project ships a service worker. It can cache and serve responses for the whole origin once hosted, so it needs explicit approval before export.',
    });
  }
  if (hasManifest) {
    findings.push({ rule: 'manifest-present', severity: 'info', file: 'manifest.webmanifest', detail: 'The project includes an installable web app manifest.' });
  }

  const blocked = findings.some((finding) => finding.severity === 'block');
  const requiresApproval = hasServiceWorker || findings.some((finding) => finding.severity === 'warn');

  return {
    allowed: !blocked,
    requiresApproval: !blocked && requiresApproval,
    findings,
    fingerprint: fingerprintOf(project),
  };
}

// Approvals are held in memory only, per content fingerprint: reloading the
// page or editing any file requires a fresh review and approval.
const approved = new Set<string>();

export function approveProject(review: ExportReview): void {
  if (!review.allowed || !review.requiresApproval) return;
  approved.add(review.fingerprint);
}

export function isProjectApproved(review: ExportReview): boolean {
  return review.allowed && (!review.requiresApproval || approved.has(review.fingerprint));
}

export function revokeApproval(review: ExportReview): void {
  approved.delete(review.fingerprint);
}

export function resetApprovals(): void {
  approved.clear();
}
