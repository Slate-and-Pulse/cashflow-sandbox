import test from 'node:test';
import assert from 'node:assert/strict';
import {
  base64ToUint8,
  decryptVault,
  encryptVault,
  evaluatePassphraseStrength,
  isVaultEnvelope,
  uint8ToBase64,
} from '../../src/core/vaultCrypto';
import { createPresetDocument, serializeCanonical } from '../../src/core/schema';

test('PBKDF2-SHA256 + AES-256-GCM vault round-trips canonical JSON cleanly', async () => {
  const doc = createPresetDocument('household', 'USD');
  const plaintext = serializeCanonical(doc);

  // Use low iteration count in unit test for speed while testing exact PBKDF2+AES-GCM codepath
  const env = await encryptVault(plaintext, 'Correct-Horse-Battery-99!', 5_000);
  assert.equal(isVaultEnvelope(env), true);
  assert.equal(env.v, 1);
  assert.equal(env.kdf, 'PBKDF2-SHA256');
  assert.equal(env.iter, 5_000);
  assert.ok(!env.ct.includes('Primary Net Pay'));

  const decrypted = await decryptVault(env, 'Correct-Horse-Battery-99!');
  assert.equal(decrypted, plaintext);
});

test('Vault rejects wrong passphrase and tampered ciphertext', async () => {
  const env = await encryptVault('{"secret":123}', 'StrongPass#2026', 2_000);

  await assert.rejects(
    () => decryptVault(env, 'WrongPass#2026'),
    /Incorrect passphrase or corrupted vault file/
  );

  const bytes = base64ToUint8(env.ct);
  bytes[0] = (bytes[0]! ^ 0xff) & 0xff;
  const tampered = { ...env, ct: uint8ToBase64(bytes) };

  await assert.rejects(
    () => decryptVault(tampered, 'StrongPass#2026'),
    /Incorrect passphrase or corrupted vault file/
  );
});

test('Chunked Base64 handles large buffers (> 64 KB) without stack overflow', () => {
  const big = new Uint8Array(80_000);
  for (let i = 0; i < big.length; i++) big[i] = i % 251;
  const b64 = uint8ToBase64(big);
  const back = base64ToUint8(b64);
  assert.equal(back.length, big.length);
  assert.equal(back[0], big[0]);
  assert.equal(back[79_999], big[79_999]);
});

test('Passphrase strength evaluator classifies weak, fair, and strong inputs', () => {
  assert.equal(evaluatePassphraseStrength('abc').level, 'weak');
  assert.equal(evaluatePassphraseStrength('password12').level, 'fair');
  assert.equal(evaluatePassphraseStrength('SlatePulse#2026!').level, 'strong');
});
