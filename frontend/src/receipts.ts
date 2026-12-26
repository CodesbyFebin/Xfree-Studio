// Cryptographically signed agent-trust receipts (ES256, Web Crypto).
//
// A receipt binds a trust evaluation to a signature by the issuing key:
//   - the payload carries the inputs (agent, operation, risk, human signal,
//     evidence signals), the derived score and decision, a unique nonce and an
//     expiry;
//   - the signature is ECDSA P-256 over the SHA-256 digest of the payload's
//     canonical JSON;
//   - the public key travels with the receipt (JWK) so a third party can
//     verify it without trusting this page.
//
// `verifyReceipt()` is the independent check: it verifies the signature,
// recomputes the policy decision from the signed inputs and rejects a receipt
// whose decision does not match the policy, is expired, or whose nonce has
// already been used (replay). An edited field breaks the signature.
//
// Trust model, stated plainly: in this demo the issuing key is generated in
// the browser and is self-signed. The signature proves the payload was not
// changed after signing and that the holder of the private key issued it; it
// does not prove who that issuer is. Supply `trustedPublicKeys` (distributed
// out of band) to make the issuer check meaningful.

import { evaluateAgentTrust, type AgentTrustInput, type AgentTrustSignals, type HumanSignal, type RiskLevel, type TrustDecision } from './agentTrust';

export const RECEIPT_SCHEMA = 'xfree-agent-receipt/v1' as const;
export const TRUST_POLICY_ID = 'xfree-agent-trust-policy/v1' as const;
export const DEFAULT_RECEIPT_TTL_MS = 10 * 60 * 1000;

export type ReceiptPayload = {
  schema: typeof RECEIPT_SCHEMA;
  policy: typeof TRUST_POLICY_ID;
  receiptId: string;
  issuedAt: string;
  expiresAt: string;
  nonce: string;
  agentName: string;
  agentRef: string;
  operation: string;
  riskLevel: RiskLevel;
  humanSignal: HumanSignal;
  signals: AgentTrustSignals;
  score: number;
  decision: TrustDecision;
};

export type SignedReceipt = {
  alg: 'ES256';
  kid: string;
  payload: ReceiptPayload;
  signature: string;
  publicKeyJwk: JsonWebKey;
};

export type ReceiptCheckName = 'schema' | 'signature' | 'policy' | 'expiry' | 'replay' | 'issuer';
export type ReceiptCheck = { name: ReceiptCheckName; ok: boolean; detail: string };

export type ReceiptVerification = {
  valid: boolean;
  checks: ReceiptCheck[];
  issuerTrust: 'trusted' | 'self-signed' | 'untrusted';
  reason: string;
};

// --- small helpers ---------------------------------------------------------------

const encoder = new TextEncoder();

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .filter((key) => record[key] !== undefined)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
    .join(',')}}`;
}

export function toBase64Url(bytes: Uint8Array<ArrayBuffer>): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

async function sha256Base64Url(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(text));
  return toBase64Url(new Uint8Array(digest));
}

/** Stable identifier for an ES256 public key: SHA-256 of its canonical JWK. */
export async function keyId(jwk: JsonWebKey): Promise<string> {
  const material = canonicalJson({ crv: jwk.crv, kty: jwk.kty, x: jwk.x, y: jwk.y });
  return (await sha256Base64Url(material)).slice(0, 22);
}

// --- issuer keys -----------------------------------------------------------------

export async function generateIssuerKeyPair(): Promise<{ privateKey: CryptoKey; publicKeyJwk: JsonWebKey; kid: string }> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const publicKeyJwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  delete publicKeyJwk.key_ops;
  delete publicKeyJwk.ext;
  return { privateKey: pair.privateKey, publicKeyJwk, kid: await keyId(publicKeyJwk) };
}

export async function importIssuerPublicKey(jwk: JsonWebKey): Promise<CryptoKey> {
  return crypto.subtle.importKey('jwk', { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
}

// --- issue -----------------------------------------------------------------------

export type CreateReceiptOptions = { now?: number; ttlMs?: number; nonce?: string };

export async function createReceipt(
  input: AgentTrustInput,
  issuer: { privateKey: CryptoKey; publicKeyJwk: JsonWebKey; kid: string },
  options: CreateReceiptOptions = {},
): Promise<SignedReceipt> {
  const now = options.now ?? Date.now();
  const ttl = options.ttlMs ?? DEFAULT_RECEIPT_TTL_MS;
  // The decision is always recomputed from the signed inputs — callers cannot
  // supply a decision or a score of their own.
  const result = evaluateAgentTrust(input);
  const payload: ReceiptPayload = {
    schema: RECEIPT_SCHEMA,
    policy: TRUST_POLICY_ID,
    receiptId: crypto.randomUUID(),
    issuedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + ttl).toISOString(),
    nonce: options.nonce ?? toBase64Url(randomBytes(18)),
    agentName: input.agentName,
    agentRef: input.agentRef,
    operation: input.operation,
    riskLevel: input.riskLevel,
    humanSignal: input.humanSignal,
    signals: { ...input.signals },
    score: result.score,
    decision: result.decision,
  };
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    issuer.privateKey,
    encoder.encode(canonicalJson(payload)),
  );
  return {
    alg: 'ES256',
    kid: issuer.kid,
    payload,
    signature: toBase64Url(new Uint8Array(signature)),
    publicKeyJwk: issuer.publicKeyJwk,
  };
}

// --- verify ----------------------------------------------------------------------

export type VerifyOptions = {
  now?: number;
  /** Public keys accepted as issuers. Omit to accept any well-formed key (self-signed). */
  trustedPublicKeys?: JsonWebKey[];
  /** Nonces already accepted by this verifier — a repeat is a replay. */
  seenNonces?: { has(nonce: string): boolean };
};

function payloadShapeOk(payload: unknown): payload is ReceiptPayload {
  if (!payload || typeof payload !== 'object') return false;
  const record = payload as Record<string, unknown>;
  const signals = record.signals as Record<string, unknown> | undefined;
  const requiredStrings = ['receiptId', 'issuedAt', 'expiresAt', 'nonce', 'agentName', 'agentRef', 'operation'];
  if (!requiredStrings.every((key) => typeof record[key] === 'string' && (record[key] as string).length > 0)) return false;
  if (record.schema !== RECEIPT_SCHEMA || record.policy !== TRUST_POLICY_ID) return false;
  if (!['low', 'elevated', 'high'].includes(String(record.riskLevel))) return false;
  if (!['clear', 'pause', 'distress'].includes(String(record.humanSignal))) return false;
  if (!['ALLOW', 'STEP_UP', 'HOLD', 'BLOCK'].includes(String(record.decision))) return false;
  if (typeof record.score !== 'number' || !Number.isFinite(record.score)) return false;
  if (!signals || typeof signals !== 'object') return false;
  const signalKeys: Array<keyof AgentTrustSignals> = ['credentialVerified', 'signatureValid', 'scopeMatches', 'behaviorNormal', 'appCheckConfigured', 'humanConfirmed'];
  if (!signalKeys.every((key) => typeof signals[key] === 'boolean')) return false;
  if (Number.isNaN(Date.parse(String(record.issuedAt))) || Number.isNaN(Date.parse(String(record.expiresAt)))) return false;
  return true;
}

export async function verifyReceipt(receipt: SignedReceipt, options: VerifyOptions = {}): Promise<ReceiptVerification> {
  const now = options.now ?? Date.now();
  const checks: ReceiptCheck[] = [];
  const add = (name: ReceiptCheckName, ok: boolean, detail: string) => checks.push({ name, ok, detail });

  const shapeOk = Boolean(receipt) && typeof receipt.signature === 'string' && receipt.alg === 'ES256'
    && Boolean(receipt.publicKeyJwk) && payloadShapeOk(receipt?.payload);
  add('schema', shapeOk, shapeOk ? 'Receipt structure and payload fields are well formed.' : 'Receipt is missing required fields or uses an unknown schema/policy.');
  if (!shapeOk) {
    return { valid: false, checks, issuerTrust: 'untrusted', reason: 'Malformed receipt — the signature and policy were not checked.' };
  }

  // Signature over canonical payload.
  let signatureOk = false;
  let signatureDetail: string;
  try {
    const key = await importIssuerPublicKey(receipt.publicKeyJwk);
    signatureOk = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      key,
      fromBase64Url(receipt.signature),
      encoder.encode(canonicalJson(receipt.payload)),
    );
    signatureDetail = signatureOk ? 'Signature matches the payload and the enclosed public key.' : 'Signature does not match the payload — the receipt was altered or signed by another key.';
  } catch {
    signatureDetail = 'Public key or signature encoding is invalid.';
  }
  add('signature', signatureOk, signatureDetail);

  // Issuer trust.
  let issuerTrust: ReceiptVerification['issuerTrust'] = 'self-signed';
  let issuerOk = true;
  let issuerDetail = 'No trusted issuer key was supplied; the receipt is self-signed and only proves integrity.';
  if (options.trustedPublicKeys?.length) {
    const ids = new Set(await Promise.all(options.trustedPublicKeys.map((jwk) => keyId(jwk))));
    issuerTrust = ids.has(receipt.kid) ? 'trusted' : 'untrusted';
    issuerOk = issuerTrust === 'trusted';
    issuerDetail = issuerOk ? 'Receipt key id matches a trusted issuer key.' : 'Receipt key id is not in the trusted issuer list.';
  } else if (receipt.kid !== (await keyId(receipt.publicKeyJwk))) {
    issuerTrust = 'untrusted';
    issuerOk = false;
    issuerDetail = 'The key id does not match the enclosed public key.';
  }
  add('issuer', issuerOk, issuerDetail);

  // Policy consistency: recompute the decision from the signed inputs.
  const recomputed = evaluateAgentTrust({
    agentName: receipt.payload.agentName,
    agentRef: receipt.payload.agentRef,
    operation: receipt.payload.operation,
    riskLevel: receipt.payload.riskLevel,
    humanSignal: receipt.payload.humanSignal,
    signals: receipt.payload.signals,
  });
  const policyOk = recomputed.score === receipt.payload.score && recomputed.decision === receipt.payload.decision;
  add('policy', policyOk, policyOk
    ? `Recomputed policy decision ${recomputed.decision} (${recomputed.score}/100) matches the signed payload.`
    : `Policy recomputation gives ${recomputed.decision} (${recomputed.score}/100) but the receipt claims ${receipt.payload.decision} (${receipt.payload.score}/100).`);

  // Expiry.
  const issued = Date.parse(receipt.payload.issuedAt);
  const expires = Date.parse(receipt.payload.expiresAt);
  const expiryOk = issued <= now && expires > now;
  add('expiry', expiryOk, expiryOk ? 'Receipt is inside its validity window.' : issued > now ? 'Receipt is issued in the future.' : 'Receipt has expired.');

  // Replay.
  const replayOk = !options.seenNonces?.has(receipt.payload.nonce);
  add('replay', replayOk, replayOk ? 'Nonce has not been seen by this verifier.' : 'Nonce was already accepted — this is a replay of an earlier receipt.');

  const valid = checks.every((check) => check.ok);
  const failed = checks.find((check) => !check.ok);
  return {
    valid,
    checks,
    issuerTrust,
    reason: valid ? (issuerTrust === 'trusted' ? 'Valid receipt from a trusted issuer.' : 'Valid signature and policy, but the issuer is self-signed.') : (failed?.detail || 'Receipt failed verification.'),
  };
}

// --- replay guard -----------------------------------------------------------------

/**
 * Remembers accepted receipt ids and nonces for the lifetime of the page (and
 * optionally localStorage) so a captured receipt cannot be replayed.
 */
export class ReplayGuard {
  private readonly seen = new Set<string>();
  constructor(private readonly storageKey: string | null = null) {
    if (storageKey && typeof localStorage !== 'undefined') {
      try {
        for (const entry of JSON.parse(localStorage.getItem(storageKey) || '[]') as string[]) this.seen.add(entry);
      } catch { /* ignore corrupt storage */ }
    }
  }
  has(nonce: string): boolean { return this.seen.has(nonce); }
  /** Returns false when the nonce was already used; otherwise records it. */
  consume(nonce: string): boolean {
    if (this.seen.has(nonce)) return false;
    this.seen.add(nonce);
    if (this.storageKey && typeof localStorage !== 'undefined') {
      try { localStorage.setItem(this.storageKey, JSON.stringify([...this.seen].slice(-200))); } catch { /* storage full or blocked */ }
    }
    return true;
  }
  size(): number { return this.seen.size; }
  clear(): void {
    this.seen.clear();
    if (this.storageKey && typeof localStorage !== 'undefined') {
      try { localStorage.removeItem(this.storageKey); } catch { /* ignore */ }
    }
  }
}
