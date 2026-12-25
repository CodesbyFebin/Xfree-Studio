// Encrypted local vault (Web Crypto).
//
// Payloads (projects, history) are encrypted in the browser with AES-256-GCM.
// The key is derived from a passphrase with PBKDF2-HMAC-SHA-256, a random
// 16-byte salt and a high iteration count. The passphrase is never stored.
// The vault envelope keeps only the KDF parameters, IV, ciphertext and an
// optional expiry (retention). A wrong passphrase or any changed byte makes
// AES-GCM authentication fail — there is no partial decryption.
//
// Limits, stated plainly: this protects data at rest against someone who can
// read localStorage but not the passphrase. It cannot protect against script
// running in this page while the vault is unlocked, and a weak passphrase can
// be brute-forced offline from the stored envelope. Use a strong passphrase.

export const VAULT_SCHEMA = 'xfree-vault/v1' as const;
export const VAULT_STORAGE_KEY = 'xfree-studio:vault:v1';
export const VAULT_ITERATIONS = 310_000;
export const VAULT_MAX_PAYLOAD_BYTES = 512 * 1024;

export type VaultEnvelope = {
  schema: typeof VAULT_SCHEMA;
  kdf: { name: 'PBKDF2'; hash: 'SHA-256'; iterations: number; salt: string };
  cipher: { name: 'AES-GCM'; iv: string; ciphertext: string };
  createdAt: string;
  expiresAt: string | null;
  bytes: number;
};

export type VaultOptions = {
  now?: number;
  /** Days before the vault expires. null / undefined = no expiry. */
  retentionDays?: number | null;
  iterations?: number;
};

export class VaultError extends Error {
  constructor(readonly code: 'VAULT_EXPIRED' | 'VAULT_AUTH_FAILED' | 'VAULT_TOO_LARGE' | 'VAULT_MALFORMED', message: string) {
    super(message);
    this.name = 'VaultError';
  }
}

const encoder = new TextEncoder();

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Additional authenticated data: binds the envelope metadata to the ciphertext. */
function aadFor(schema: string, createdAt: string, expiresAt: string | null): Uint8Array<ArrayBuffer> {
  return encoder.encode(`${schema}|${createdAt}|${expiresAt ?? 'never'}`);
}

export async function encryptVault(plaintext: string, passphrase: string, options: VaultOptions = {}): Promise<VaultEnvelope> {
  if (passphrase.length < 8) throw new VaultError('VAULT_MALFORMED', 'Use a passphrase of at least 8 characters.');
  const bytes = encoder.encode(plaintext);
  if (bytes.length > VAULT_MAX_PAYLOAD_BYTES) throw new VaultError('VAULT_TOO_LARGE', 'The vault payload is larger than the 512 KB limit.');
  const now = options.now ?? Date.now();
  const iterations = options.iterations ?? VAULT_ITERATIONS;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const createdAt = new Date(now).toISOString();
  const expiresAt = options.retentionDays ? new Date(now + options.retentionDays * 86_400_000).toISOString() : null;
  const key = await deriveKey(passphrase, salt, iterations);
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: aadFor(VAULT_SCHEMA, createdAt, expiresAt) },
    key,
    bytes,
  );
  return {
    schema: VAULT_SCHEMA,
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations, salt: toBase64Url(salt) },
    cipher: { name: 'AES-GCM', iv: toBase64Url(iv), ciphertext: toBase64Url(new Uint8Array(ciphertext)) },
    createdAt,
    expiresAt,
    bytes: bytes.length,
  };
}

function envelopeShapeOk(value: unknown): value is VaultEnvelope {
  if (!value || typeof value !== 'object') return false;
  const envelope = value as VaultEnvelope;
  return envelope.schema === VAULT_SCHEMA
    && envelope.kdf?.name === 'PBKDF2' && envelope.kdf.hash === 'SHA-256'
    && Number.isInteger(envelope.kdf.iterations) && envelope.kdf.iterations >= 1000
    && typeof envelope.kdf.salt === 'string' && typeof envelope.cipher?.iv === 'string' && typeof envelope.cipher?.ciphertext === 'string'
    && envelope.cipher?.name === 'AES-GCM'
    && typeof envelope.createdAt === 'string'
    && (envelope.expiresAt === null || typeof envelope.expiresAt === 'string');
}

export function isVaultExpired(envelope: VaultEnvelope, now: number = Date.now()): boolean {
  return Boolean(envelope.expiresAt) && Date.parse(envelope.expiresAt as string) <= now;
}

export async function decryptVault(envelope: VaultEnvelope, passphrase: string, now: number = Date.now()): Promise<string> {
  if (!envelopeShapeOk(envelope)) throw new VaultError('VAULT_MALFORMED', 'The stored vault is malformed.');
  if (isVaultExpired(envelope, now)) throw new VaultError('VAULT_EXPIRED', 'This vault has expired under its retention setting and can no longer be decrypted.');
  const key = await deriveKey(passphrase, fromBase64Url(envelope.kdf.salt), envelope.kdf.iterations);
  try {
    const plaintext = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64Url(envelope.cipher.iv), additionalData: aadFor(envelope.schema, envelope.createdAt, envelope.expiresAt) },
      key,
      fromBase64Url(envelope.cipher.ciphertext),
    );
    return new TextDecoder().decode(plaintext);
  } catch {
    throw new VaultError('VAULT_AUTH_FAILED', 'Wrong passphrase, or the stored vault was modified.');
  }
}

// --- localStorage helpers (no-ops when storage is unavailable) --------------------

export function saveVault(envelope: VaultEnvelope): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(envelope));
}

export function loadVault(): VaultEnvelope | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const value: unknown = JSON.parse(localStorage.getItem(VAULT_STORAGE_KEY) || 'null');
    return envelopeShapeOk(value) ? value : null;
  } catch {
    return null;
  }
}

export function deleteVault(): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.removeItem(VAULT_STORAGE_KEY);
}

export function vaultSummary(envelope: VaultEnvelope | null): string {
  if (!envelope) return 'No vault stored';
  const created = new Date(envelope.createdAt).toLocaleString();
  return envelope.expiresAt ? `Stored ${created} · expires ${new Date(envelope.expiresAt).toLocaleDateString()}` : `Stored ${created} · no expiry`;
}
