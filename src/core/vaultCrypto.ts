/**
 * Zero-dependency native Web Crypto API encrypted vault (.cashflow.enc).
 * Uses PBKDF2-SHA256 + AES-256-GCM with 16-byte random salt & 12-byte random IV.
 */

export const DEFAULT_PBKDF2_ITERATIONS = 600_000;
const MIN_PBKDF2_ITERATIONS = 1_000;
const MAX_PBKDF2_ITERATIONS = 2_000_000;
const BASE64_CHUNK_SIZE = 32 * 1024;

export interface VaultEnvelope {
  v: 1;
  kdf: 'PBKDF2-SHA256';
  iter: number;
  salt: string;
  iv: string;
  ct: string;
}

/**
 * Copy Uint8Array into a fresh exact-length ArrayBuffer for TS 5.7+ BufferSource safety.
 */
export function toExactBuffer(bytes: Uint8Array): ArrayBuffer {
  const out = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(out).set(bytes);
  return out;
}

export function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += BASE64_CHUNK_SIZE) {
    const slice = bytes.subarray(i, Math.min(i + BASE64_CHUNK_SIZE, bytes.length));
    let chunk = '';
    for (let j = 0; j < slice.length; j++) {
      chunk += String.fromCharCode(slice[j]!);
    }
    binary += chunk;
  }
  return btoa(binary);
}

export function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64.trim());
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function getCryptoSubtle(): SubtleCrypto {
  const c = globalThis.crypto;
  if (!c || !c.subtle) {
    throw new Error('Web Crypto API is not available in this environment.');
  }
  return c.subtle;
}

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array,
  iterations: number,
  usage: KeyUsage[]
): Promise<CryptoKey> {
  const subtle = getCryptoSubtle();
  const encoder = new TextEncoder();
  const keyMaterial = await subtle.importKey(
    'raw',
    toExactBuffer(encoder.encode(passphrase)),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toExactBuffer(salt),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    usage
  );
}

export function isVaultEnvelope(value: unknown): value is VaultEnvelope {
  if (!value || typeof value !== 'object') return false;
  const rec = value as Record<string, unknown>;
  return (
    rec.v === 1 &&
    rec.kdf === 'PBKDF2-SHA256' &&
    typeof rec.iter === 'number' &&
    Number.isInteger(rec.iter) &&
    rec.iter >= MIN_PBKDF2_ITERATIONS &&
    rec.iter <= MAX_PBKDF2_ITERATIONS &&
    typeof rec.salt === 'string' &&
    typeof rec.iv === 'string' &&
    typeof rec.ct === 'string'
  );
}

export async function encryptVault(
  plaintextJson: string,
  passphrase: string,
  iterations: number = DEFAULT_PBKDF2_ITERATIONS
): Promise<VaultEnvelope> {
  if (!passphrase || passphrase.length < 4) {
    throw new Error('Passphrase must be at least 4 characters long.');
  }
  const safeIter = Math.max(
    MIN_PBKDF2_ITERATIONS,
    Math.min(MAX_PBKDF2_ITERATIONS, Math.round(iterations))
  );
  const subtle = getCryptoSubtle();
  const salt = new Uint8Array(16);
  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(salt);
  globalThis.crypto.getRandomValues(iv);

  const key = await deriveAesKey(passphrase, salt, safeIter, ['encrypt']);
  const plaintextBytes = new TextEncoder().encode(plaintextJson);
  const ciphertext = await subtle.encrypt(
    { name: 'AES-GCM', iv: toExactBuffer(iv) },
    key,
    toExactBuffer(plaintextBytes)
  );

  return {
    v: 1,
    kdf: 'PBKDF2-SHA256',
    iter: safeIter,
    salt: uint8ToBase64(salt),
    iv: uint8ToBase64(iv),
    ct: uint8ToBase64(new Uint8Array(ciphertext)),
  };
}

export async function decryptVault(
  envelopeInput: unknown,
  passphrase: string
): Promise<string> {
  if (!isVaultEnvelope(envelopeInput)) {
    throw new Error('Invalid encrypted vault file format.');
  }
  if (!passphrase) {
    throw new Error('Enter the vault passphrase to decrypt.');
  }

  const salt = base64ToUint8(envelopeInput.salt);
  const iv = base64ToUint8(envelopeInput.iv);
  const ct = base64ToUint8(envelopeInput.ct);
  if (salt.length < 8 || iv.length !== 12 || ct.length < 16) {
    throw new Error('Corrupted encrypted vault parameters.');
  }

  const subtle = getCryptoSubtle();
  const key = await deriveAesKey(passphrase, salt, envelopeInput.iter, ['decrypt']);

  try {
    const plainBuf = await subtle.decrypt(
      { name: 'AES-GCM', iv: toExactBuffer(iv) },
      key,
      toExactBuffer(ct)
    );
    return new TextDecoder().decode(plainBuf);
  } catch {
    throw new Error('Incorrect passphrase or corrupted vault file.');
  }
}

export function evaluatePassphraseStrength(passphrase: string): {
  level: 'weak' | 'fair' | 'strong';
  label: string;
} {
  if (passphrase.length < 8) {
    return { level: 'weak', label: 'Too short (use 8+ characters)' };
  }
  let score = 0;
  if (passphrase.length >= 12) score++;
  if (/[a-z]/.test(passphrase) && /[A-Z]/.test(passphrase)) score++;
  if (/\d/.test(passphrase)) score++;
  if (/[^a-zA-Z0-9]/.test(passphrase)) score++;
  if (score >= 3 || passphrase.length >= 16) {
    return { level: 'strong', label: 'Strong passphrase' };
  }
  return { level: 'fair', label: 'Fair passphrase (add length or symbols)' };
}
