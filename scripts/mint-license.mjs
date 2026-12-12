/**
 * Mint an offline Ed25519 signed Cashflow Sandbox Pro license key (`CFS1.<payload>.<sig>`).
 *
 * Usage:
 *   # 1. Generate a fresh Ed25519 keypair (one-time; keep private key outside git):
 *   node scripts/mint-license.mjs --keygen
 *
 *   # 2. Mint an offline key for a customer using your PKCS8 private key (base64):
 *   CFS_PRIVATE_KEY_B64="..." node scripts/mint-license.mjs --email user@example.com
 */
import crypto from 'node:crypto';

function toBase64Url(buf) {
  return Buffer.from(buf)
    .toString('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
}

const args = process.argv.slice(2);

if (args.includes('--keygen')) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const spkiB64 = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  const pkcs8B64 = privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64');
  console.log('=== Ed25519 Keypair Generated ===');
  console.log('Public SPKI (base64 - paste into DEFAULT_OFFLINE_ED25519_SPKI_B64 in src/core/license.ts):');
  console.log(spkiB64);
  console.log('\nPrivate PKCS8 (base64 - KEEP SECRET, NEVER COMMIT):');
  console.log(pkcs8B64);
  process.exit(0);
}

const pkcs8B64 = process.env.CFS_PRIVATE_KEY_B64 || '';
if (!pkcs8B64) {
  console.error('Missing CFS_PRIVATE_KEY_B64 env var. Run with --keygen first.');
  process.exit(1);
}

const emailIdx = args.indexOf('--email');
const email = emailIdx !== -1 && args[emailIdx + 1] ? args[emailIdx + 1] : undefined;

const payload = {
  product: 'cashflow-sandbox',
  tier: 'pro',
  issuedAt: new Date().toISOString().slice(0, 10),
  ...(email ? { email } : {}),
};

const payloadPart = toBase64Url(Buffer.from(JSON.stringify(payload), 'utf8'));
const signingInput = Buffer.from(`CFS1.${payloadPart}`, 'utf8');

const privateKey = crypto.createPrivateKey({
  key: Buffer.from(pkcs8B64, 'base64'),
  format: 'der',
  type: 'pkcs8',
});

const sig = crypto.sign(null, signingInput, privateKey);
const key = `CFS1.${payloadPart}.${toBase64Url(sig)}`;
console.log(key);
