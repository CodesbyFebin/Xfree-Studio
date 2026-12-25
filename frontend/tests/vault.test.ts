import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  VAULT_ITERATIONS,
  VaultError,
  decryptVault,
  encryptVault,
  isVaultExpired,
  vaultSummary,
  type VaultEnvelope,
} from '../src/vault';

const now = Date.parse('2026-12-26T10:00:00.000Z');
const passphrase = 'correct horse battery staple';
const payload = JSON.stringify({ projects: [{ name: 'notes', files: [{ path: 'index.html', content: '<h1>hi</h1>' }] }] });

test('a vault round-trips with AES-256-GCM and PBKDF2 parameters', async () => {
  const envelope = await encryptVault(payload, passphrase, { now });
  assert.equal(envelope.schema, 'xfree-vault/v1');
  assert.equal(envelope.kdf.name, 'PBKDF2');
  assert.equal(envelope.kdf.hash, 'SHA-256');
  assert.equal(envelope.kdf.iterations, VAULT_ITERATIONS);
  assert.equal(envelope.cipher.name, 'AES-GCM');
  assert.equal(envelope.expiresAt, null);
  assert.equal(JSON.stringify(envelope).includes('notes'), false, 'ciphertext must not contain the plaintext');
  assert.equal(await decryptVault(envelope, passphrase, now), payload);
});

test('a wrong passphrase fails authentication', async () => {
  const envelope = await encryptVault(payload, passphrase, { now, iterations: 1000 });
  await assert.rejects(() => decryptVault(envelope, 'wrong passphrase', now), (error: unknown) => error instanceof VaultError && error.code === 'VAULT_AUTH_FAILED');
});

test('tampering with ciphertext, iv or metadata is detected', async () => {
  const envelope = await encryptVault(payload, passphrase, { now, iterations: 1000, retentionDays: 7 });
  const flip = (value: string) => value.slice(0, -2) + (value.endsWith('AA') ? 'BB' : 'AA');
  const tampered: VaultEnvelope[] = [
    { ...envelope, cipher: { ...envelope.cipher, ciphertext: flip(envelope.cipher.ciphertext) } },
    { ...envelope, cipher: { ...envelope.cipher, iv: flip(envelope.cipher.iv) } },
    { ...envelope, expiresAt: new Date(now + 365 * 86_400_000).toISOString() },
  ];
  for (const candidate of tampered) {
    await assert.rejects(() => decryptVault(candidate, passphrase, now), (error: unknown) => error instanceof VaultError && error.code === 'VAULT_AUTH_FAILED');
  }
});

test('retention expiry blocks decryption and reports the state', async () => {
  const envelope = await encryptVault(payload, passphrase, { now, iterations: 1000, retentionDays: 7 });
  assert.ok(envelope.expiresAt);
  assert.equal(isVaultExpired(envelope, now + 6 * 86_400_000), false);
  assert.equal(isVaultExpired(envelope, now + 7 * 86_400_000), true);
  await assert.rejects(() => decryptVault(envelope, passphrase, now + 8 * 86_400_000), (error: unknown) => error instanceof VaultError && error.code === 'VAULT_EXPIRED');
  assert.match(vaultSummary(envelope), /expires/);
});

test('short passphrases, oversized payloads and malformed envelopes are rejected', async () => {
  await assert.rejects(() => encryptVault(payload, 'short', { now }), /at least 8 characters/);
  await assert.rejects(() => encryptVault('x'.repeat(600_000), passphrase, { now }), (error: unknown) => error instanceof VaultError && error.code === 'VAULT_TOO_LARGE');
  await assert.rejects(() => decryptVault({ ...({} as VaultEnvelope) }, passphrase, now), (error: unknown) => error instanceof VaultError && error.code === 'VAULT_MALFORMED');
});

test('each encryption uses fresh salt and iv', async () => {
  const a = await encryptVault(payload, passphrase, { now, iterations: 1000 });
  const b = await encryptVault(payload, passphrase, { now, iterations: 1000 });
  assert.notEqual(a.kdf.salt, b.kdf.salt);
  assert.notEqual(a.cipher.iv, b.cipher.iv);
  assert.notEqual(a.cipher.ciphertext, b.cipher.ciphertext);
});
