import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isLocalPreviewAllowed,
  POLAR_ORGANIZATION_ID,
  POLAR_VALIDATE_URL,
  validateLicenseKey,
  verifyOfflineLicenseKey,
} from '../../src/core/license';

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!);
  return btoa(bin).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

test('validateLicenseKey calls Polar validate endpoint with exact org ID and grants Pro', async () => {
  let capturedUrl = '';
  let capturedBody = '';

  const mockFetch = async (input: string, init?: RequestInit): Promise<Response> => {
    capturedUrl = input;
    capturedBody = String(init?.body ?? '');
    return new Response(
      JSON.stringify({ status: 'granted', customer: { email: 'user@example.com' } }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  const res = await validateLicenseKey('CFS-TEST-1234-ABCD', { fetchImpl: mockFetch });
  assert.equal(res.ok, true);
  assert.equal(res.state.isPro, true);
  assert.equal(res.state.source, 'polar');
  assert.equal(capturedUrl, POLAR_VALIDATE_URL);
  assert.deepEqual(JSON.parse(capturedBody), {
    key: 'CFS-TEST-1234-ABCD',
    organization_id: POLAR_ORGANIZATION_ID,
  });
});

test('validateLicenseKey rejects malformed prefix without making any network request', async () => {
  let called = false;
  const mockFetch = async (): Promise<Response> => {
    called = true;
    return new Response('{}', { status: 200 });
  };

  const res = await validateLicenseKey('INVALID-KEY-999', { fetchImpl: mockFetch });
  assert.equal(res.ok, false);
  assert.equal(res.state.isPro, false);
  assert.equal(called, false);
});

test('Offline Ed25519 CFS1. license key verifies 100% locally and rejects tampered payload', async () => {
  const keyPair = (await crypto.subtle.generateKey(
    { name: 'Ed25519' },
    true,
    ['sign', 'verify']
  )) as CryptoKeyPair;

  const payload = JSON.stringify({
    product: 'cashflow-sandbox',
    tier: 'pro',
    email: 'offline@example.com',
  });
  const payloadB64 = toBase64Url(new TextEncoder().encode(payload));
  const data = new TextEncoder().encode(`CFS1.${payloadB64}`);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'Ed25519' }, keyPair.privateKey, data));
  const keyStr = `CFS1.${payloadB64}.${toBase64Url(sig)}`;

  const okRes = await verifyOfflineLicenseKey(keyStr, { publicKey: keyPair.publicKey });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.state.isPro, true);
  assert.equal(okRes.state.source, 'offline-ed25519');

  // Tamper payload
  const badKey = `CFS1.${toBase64Url(new TextEncoder().encode('{"product":"cashflow-sandbox","tier":"pro","email":"evil@example.com"}'))}.${toBase64Url(sig)}`;
  const badRes = await verifyOfflineLicenseKey(badKey, { publicKey: keyPair.publicKey });
  assert.equal(badRes.ok, false);
  assert.equal(badRes.state.isPro, false);
});

test('isLocalPreviewAllowed permits localhost/127.0.0.1/?preview=1 and blocks production host', () => {
  assert.equal(isLocalPreviewAllowed({ hostname: 'localhost', search: '' }), true);
  assert.equal(isLocalPreviewAllowed({ hostname: '127.0.0.1', search: '' }), true);
  assert.equal(isLocalPreviewAllowed({ hostname: 'cashflowsandbox.com', search: '?preview=1' }), true);
  assert.equal(isLocalPreviewAllowed({ hostname: 'cashflowsandbox.com', search: '' }), false);
});
