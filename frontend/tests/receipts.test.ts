import assert from 'node:assert/strict';
import { test } from 'node:test';
import { trustPresets } from '../src/agentTrust';
import {
  ReplayGuard,
  canonicalJson,
  createReceipt,
  generateIssuerKeyPair,
  keyId,
  verifyReceipt,
  type SignedReceipt,
} from '../src/receipts';

const now = Date.parse('2026-12-26T10:00:00.000Z');
const input = trustPresets[0].input; // verified assistant -> ALLOW

async function issued(): Promise<{ receipt: SignedReceipt; issuer: Awaited<ReturnType<typeof generateIssuerKeyPair>> }> {
  const issuer = await generateIssuerKeyPair();
  const receipt = await createReceipt(input, issuer, { now });
  return { receipt, issuer };
}

test('a freshly issued receipt verifies and records the derived decision', async () => {
  const { receipt } = await issued();
  assert.equal(receipt.alg, 'ES256');
  assert.equal(receipt.payload.decision, 'ALLOW');
  assert.equal(receipt.payload.score, 100);
  const verification = await verifyReceipt(receipt, { now: now + 1000 });
  assert.equal(verification.valid, true, verification.reason);
  assert.equal(verification.issuerTrust, 'self-signed');
  assert.deepEqual(verification.checks.map((check) => check.name), ['schema', 'signature', 'issuer', 'policy', 'expiry', 'replay']);
  assert.ok(verification.checks.every((check) => check.ok));
});

test('editing any signed field breaks the signature', async () => {
  const { receipt } = await issued();
  const tampered: SignedReceipt = { ...receipt, payload: { ...receipt.payload, decision: 'ALLOW', agentName: 'Someone Else' } };
  const verification = await verifyReceipt(tampered, { now: now + 1000 });
  assert.equal(verification.valid, false);
  assert.equal(verification.checks.find((check) => check.name === 'signature')?.ok, false);
  assert.equal(verification.checks.find((check) => check.name === 'policy')?.ok, true, 'policy still matches because only the name changed');
});

test('a signed payload whose decision does not follow the policy is rejected', async () => {
  const { receipt, issuer } = await issued();
  const forgedPayload = { ...receipt.payload, decision: 'ALLOW' as const, signals: { ...receipt.payload.signals, signatureValid: false } };
  // Re-sign the inconsistent payload with the real issuer key.
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, issuer.privateKey, new TextEncoder().encode(canonicalJson(forgedPayload)));
  const forged: SignedReceipt = { ...receipt, payload: forgedPayload, signature: Buffer.from(new Uint8Array(signature)).toString('base64url') };
  const verification = await verifyReceipt(forged, { now: now + 1000 });
  assert.equal(verification.checks.find((check) => check.name === 'signature')?.ok, true);
  assert.equal(verification.checks.find((check) => check.name === 'policy')?.ok, false);
  assert.equal(verification.valid, false);
});

test('the issuer can be checked against an out-of-band trusted key list', async () => {
  const { receipt, issuer } = await issued();
  const trusted = await verifyReceipt(receipt, { now: now + 1000, trustedPublicKeys: [issuer.publicKeyJwk] });
  assert.equal(trusted.valid, true);
  assert.equal(trusted.issuerTrust, 'trusted');

  const other = await generateIssuerKeyPair();
  const untrusted = await verifyReceipt(receipt, { now: now + 1000, trustedPublicKeys: [other.publicKeyJwk] });
  assert.equal(untrusted.valid, false);
  assert.equal(untrusted.issuerTrust, 'untrusted');
  assert.equal(untrusted.checks.find((check) => check.name === 'issuer')?.ok, false);
});

test('a receipt whose key id does not match its public key is rejected', async () => {
  const { receipt } = await issued();
  const swapped: SignedReceipt = { ...receipt, kid: 'not-the-key-id' };
  const verification = await verifyReceipt(swapped, { now: now + 1000 });
  assert.equal(verification.issuerTrust, 'untrusted');
  assert.equal(verification.valid, false);
});

test('expired and future-dated receipts are rejected', async () => {
  const { receipt } = await issued();
  const expired = await verifyReceipt(receipt, { now: now + 11 * 60 * 1000 });
  assert.equal(expired.checks.find((check) => check.name === 'expiry')?.ok, false);
  assert.equal(expired.valid, false);
  const future = await verifyReceipt(receipt, { now: now - 1000 });
  assert.equal(future.checks.find((check) => check.name === 'expiry')?.ok, false);
});

test('a replayed nonce is rejected', async () => {
  const { receipt } = await issued();
  const guard = new ReplayGuard();
  assert.equal(guard.consume(receipt.payload.nonce), true);
  assert.equal(guard.consume(receipt.payload.nonce), false);
  const replayed = await verifyReceipt(receipt, { now: now + 1000, seenNonces: new Set([receipt.payload.nonce]) });
  assert.equal(replayed.checks.find((check) => check.name === 'replay')?.ok, false);
  assert.equal(replayed.valid, false);
});

test('malformed receipts are rejected before signature checks', async () => {
  const { receipt } = await issued();
  const malformed = { ...receipt, payload: { ...receipt.payload, schema: 'other/v9' } } as unknown as SignedReceipt;
  const verification = await verifyReceipt(malformed, { now: now + 1000 });
  assert.equal(verification.valid, false);
  assert.equal(verification.checks.length, 1);
  assert.equal(verification.checks[0].name, 'schema');
});

test('canonical JSON is key-order independent and key ids are stable', async () => {
  assert.equal(canonicalJson({ b: 1, a: { d: 2, c: [1, { z: 1, y: 2 }] } }), '{"a":{"c":[1,{"y":2,"z":1}],"d":2},"b":1}');
  const issuer = await generateIssuerKeyPair();
  assert.equal(await keyId(issuer.publicKeyJwk), issuer.kid);
  assert.equal(issuer.kid.length, 22);
});
