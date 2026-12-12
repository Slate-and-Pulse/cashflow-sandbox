import { toExactBuffer } from './vaultCrypto';

export const POLAR_ORGANIZATION_ID = '9c59b4d6-f22f-4a84-ab7b-11d1d6a61d16';
export const POLAR_VALIDATE_URL =
  'https://api.polar.sh/v1/customer-portal/license-keys/validate';
export const POLAR_CHECKOUT_URL =
  'https://buy.polar.sh/polar_cl_9PneFQFv0HHFzBknuPG8MUqjihgKMCHQUUd950TtkT2';
export const POLAR_KEY_PREFIX = 'CFS-';
export const OFFLINE_KEY_PREFIX = 'CFS1.';

// Placeholder Ed25519 SPKI public key (base64) for Slate & Pulse offline CFS1. keys.
// Unit tests can pass a freshly generated CryptoKey via options.publicKey.
const DEFAULT_OFFLINE_ED25519_SPKI_B64 = '';

const LS_LICENSE_KEY = 'cf_sandbox_license_v1';
const LS_PREVIEW_PRO_KEY = 'cf_sandbox_local_preview_pro_v1';

export type LicenseSource = 'free' | 'polar' | 'offline-ed25519' | 'local-preview';

export interface LicenseState {
  isPro: boolean;
  source: LicenseSource;
  keyPreview: string | null;
  validatedAt: number | null;
  customerEmail?: string | null;
}

export interface LicenseValidationResult {
  ok: boolean;
  state: LicenseState;
  message: string;
}

function maskKey(key: string): string {
  const clean = key.trim();
  if (clean.length <= 10) return clean;
  return `${clean.slice(0, 6)}...${clean.slice(-4)}`;
}

function base64UrlToUint8(b64u: string): Uint8Array {
  const padded = b64u.replaceAll('-', '+').replaceAll('_', '/') +
    '='.repeat((4 - (b64u.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export function isLocalPreviewAllowed(loc?: Pick<Location, 'hostname' | 'search'>): boolean {
  const target = loc ?? (typeof window !== 'undefined' ? window.location : null);
  if (!target) return false;
  const host = target.hostname.toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1') {
    return true;
  }
  const params = new URLSearchParams(target.search || '');
  return params.get('preview') === '1';
}

export function getFreeLicenseState(): LicenseState {
  return {
    isPro: false,
    source: 'free',
    keyPreview: null,
    validatedAt: null,
  };
}

export function loadLicenseState(
  loc?: Pick<Location, 'hostname' | 'search'>
): LicenseState {
  try {
    if (typeof globalThis.localStorage !== 'undefined') {
      const raw = globalThis.localStorage.getItem(LS_LICENSE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<LicenseState>;
        if (parsed.isPro && (parsed.source === 'polar' || parsed.source === 'offline-ed25519')) {
          return {
            isPro: true,
            source: parsed.source,
            keyPreview: typeof parsed.keyPreview === 'string' ? parsed.keyPreview : null,
            validatedAt: typeof parsed.validatedAt === 'number' ? parsed.validatedAt : Date.now(),
            customerEmail: typeof parsed.customerEmail === 'string' ? parsed.customerEmail : null,
          };
        }
      }
      if (
        isLocalPreviewAllowed(loc) &&
        globalThis.localStorage.getItem(LS_PREVIEW_PRO_KEY) === '1'
      ) {
        return {
          isPro: true,
          source: 'local-preview',
          keyPreview: 'LOCAL-PREVIEW',
          validatedAt: Date.now(),
        };
      }
    }
  } catch {
    // ignore storage failures
  }
  return getFreeLicenseState();
}

export function persistLicenseState(state: LicenseState): void {
  try {
    if (typeof globalThis.localStorage === 'undefined') return;
    if (state.isPro && (state.source === 'polar' || state.source === 'offline-ed25519')) {
      globalThis.localStorage.setItem(LS_LICENSE_KEY, JSON.stringify(state));
    } else if (!state.isPro) {
      globalThis.localStorage.removeItem(LS_LICENSE_KEY);
    }
  } catch {
    // ignore
  }
}

export function setLocalProPreview(
  enabled: boolean,
  loc?: Pick<Location, 'hostname' | 'search'>
): LicenseState {
  if (!isLocalPreviewAllowed(loc)) {
    return loadLicenseState(loc);
  }
  try {
    if (typeof globalThis.localStorage !== 'undefined') {
      if (enabled) {
        globalThis.localStorage.setItem(LS_PREVIEW_PRO_KEY, '1');
      } else {
        globalThis.localStorage.removeItem(LS_PREVIEW_PRO_KEY);
      }
    }
  } catch {
    // ignore
  }
  return loadLicenseState(loc);
}

export function clearLicenseState(): LicenseState {
  try {
    if (typeof globalThis.localStorage !== 'undefined') {
      globalThis.localStorage.removeItem(LS_LICENSE_KEY);
      globalThis.localStorage.removeItem(LS_PREVIEW_PRO_KEY);
    }
  } catch {
    // ignore
  }
  return getFreeLicenseState();
}

export interface OfflineVerifyOptions {
  publicKey?: CryptoKey;
  spkiBase64?: string;
}

/**
 * Verify an offline Ed25519 key formatted as `CFS1.<payloadB64Url>.<sigB64Url>`.
 * Runs 100% offline with zero network calls.
 */
export async function verifyOfflineLicenseKey(
  rawKey: string,
  options: OfflineVerifyOptions = {}
): Promise<LicenseValidationResult> {
  const key = rawKey.trim();
  if (!key.startsWith(OFFLINE_KEY_PREFIX)) {
    return {
      ok: false,
      state: getFreeLicenseState(),
      message: 'Offline license keys must start with CFS1.',
    };
  }

  const parts = key.split('.');
  if (parts.length !== 3 || !parts[1] || !parts[2]) {
    return {
      ok: false,
      state: getFreeLicenseState(),
      message: 'Malformed offline license key structure.',
    };
  }

  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    return {
      ok: false,
      state: getFreeLicenseState(),
      message: 'Web Crypto API is unavailable for offline verification.',
    };
  }

  try {
    let pubKey = options.publicKey;
    if (!pubKey) {
      const spki = options.spkiBase64 ?? DEFAULT_OFFLINE_ED25519_SPKI_B64;
      if (!spki) {
        return {
          ok: false,
          state: getFreeLicenseState(),
          message: 'Offline signing key is not configured for this build.',
        };
      }
      const spkiBytes = base64UrlToUint8(spki);
      pubKey = await subtle.importKey(
        'spki',
        toExactBuffer(spkiBytes),
        { name: 'Ed25519' },
        false,
        ['verify']
      );
    }

    const payloadPart = parts[1];
    const sigBytes = base64UrlToUint8(parts[2]);
    const signedData = new TextEncoder().encode(`CFS1.${payloadPart}`);

    const valid = await subtle.verify(
      { name: 'Ed25519' },
      pubKey,
      toExactBuffer(sigBytes),
      toExactBuffer(signedData)
    );

    if (!valid) {
      return {
        ok: false,
        state: getFreeLicenseState(),
        message: 'Offline license signature is invalid.',
      };
    }

    const payloadText = new TextDecoder().decode(base64UrlToUint8(payloadPart));
    const payload = JSON.parse(payloadText) as {
      product?: string;
      tier?: string;
      email?: string;
    };

    if (payload.product !== 'cashflow-sandbox' || payload.tier !== 'pro') {
      return {
        ok: false,
        state: getFreeLicenseState(),
        message: 'Offline key is not valid for Cashflow Sandbox Pro.',
      };
    }

    const state: LicenseState = {
      isPro: true,
      source: 'offline-ed25519',
      keyPreview: maskKey(key),
      validatedAt: Date.now(),
      customerEmail: typeof payload.email === 'string' ? payload.email : null,
    };
    persistLicenseState(state);
    return {
      ok: true,
      state,
      message: 'Offline Pro license verified on this device.',
    };
  } catch {
    return {
      ok: false,
      state: getFreeLicenseState(),
      message: 'Unable to verify offline license key.',
    };
  }
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * The ONLY permitted outbound network request in the entire application:
 * user-initiated Polar license key validation sending only key + org ID.
 */
export async function validateLicenseKey(
  rawKey: string,
  options: { fetchImpl?: FetchLike; offline?: OfflineVerifyOptions } = {}
): Promise<LicenseValidationResult> {
  const key = rawKey.trim();
  if (!key) {
    return {
      ok: false,
      state: getFreeLicenseState(),
      message: 'Enter a license key (starts with CFS- or CFS1.).',
    };
  }

  if (key.startsWith(OFFLINE_KEY_PREFIX)) {
    return verifyOfflineLicenseKey(key, options.offline);
  }

  if (!key.startsWith(POLAR_KEY_PREFIX) || key.length < 10) {
    return {
      ok: false,
      state: getFreeLicenseState(),
      message: 'Cashflow Sandbox license keys start with CFS- (or CFS1. for offline keys).',
    };
  }

  const doFetch: FetchLike | undefined =
    options.fetchImpl ?? (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : undefined);

  if (!doFetch) {
    return {
      ok: false,
      state: getFreeLicenseState(),
      message: 'Network fetch is unavailable in this environment.',
    };
  }

  try {
    const res = await doFetch(POLAR_VALIDATE_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        key,
        organization_id: POLAR_ORGANIZATION_ID,
      }),
    });

    if (!res.ok) {
      return {
        ok: false,
        state: getFreeLicenseState(),
        message:
          res.status === 404 || res.status === 422
            ? 'License key not recognized. Double-check the key and try again.'
            : `License validation returned HTTP ${res.status}.`,
      };
    }

    const data = (await res.json()) as {
      status?: string;
      customer?: { email?: string };
    };

    if (data.status !== 'granted') {
      return {
        ok: false,
        state: getFreeLicenseState(),
        message: `License key status is "${data.status ?? 'inactive'}".`,
      };
    }

    const state: LicenseState = {
      isPro: true,
      source: 'polar',
      keyPreview: maskKey(key),
      validatedAt: Date.now(),
      customerEmail: data.customer?.email ?? null,
    };
    persistLicenseState(state);

    return {
      ok: true,
      state,
      message: 'Cashflow Sandbox Pro activated and cached for offline use.',
    };
  } catch {
    return {
      ok: false,
      state: getFreeLicenseState(),
      message:
        'Could not reach Polar validation server. Check your connection or use an offline CFS1. key.',
    };
  }
}
