import type { TranslationParams } from '../../core/i18n.service';

export type JwtMode = 'decode' | 'encode';

export type HmacAlgorithm = 'HS256' | 'HS384' | 'HS512';
export type RsaPkcsAlgorithm = 'RS256' | 'RS384' | 'RS512';
export type RsaPssAlgorithm = 'PS256' | 'PS384' | 'PS512';
export type EcdsaAlgorithm = 'ES256' | 'ES384' | 'ES512';
export type AsymmetricAlgorithm = RsaPkcsAlgorithm | RsaPssAlgorithm | EcdsaAlgorithm;
export type JwtAlgorithm = HmacAlgorithm | AsymmetricAlgorithm | 'none';

export type JwtVerifyState = 'idle' | 'verifying' | 'valid' | 'invalid' | 'unsecured' | 'unsupported';

export interface DecodedJwt {
  rawHeader: string;
  rawPayload: string;
  rawSignature: string;
  signingInput: string;
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  headerJson: string;
  payloadJson: string;
  algorithm: string;
  type: string;
}

export interface SignedJwt {
  token: string;
  headerPart: string;
  payloadPart: string;
  signaturePart: string;
}

export interface JwtClaimRow {
  key: string;
  labelKey: string;
  raw: string;
  formatted?: string;
  iso?: string;
  status?: 'valid' | 'expired' | 'notYet';
}

export type DecodeJwtResult =
  | { ok: true; data: DecodedJwt }
  | { ok: false; key: string; params?: TranslationParams };

export type SignJwtResult =
  | { ok: true; data: SignedJwt }
  | { ok: false; key: string; params?: TranslationParams };

export const SUPPORTED_ALGORITHMS: readonly JwtAlgorithm[] = [
  'HS256', 'HS384', 'HS512',
  'RS256', 'RS384', 'RS512',
  'PS256', 'PS384', 'PS512',
  'ES256', 'ES384', 'ES512',
  'none'
];

/** Client-side size/depth caps prevent browser lockups on malformed tokens. */
export const MAX_JWT_BYTES = 256 * 1024;
const MAX_JSON_DEPTH = 32;
const BASE64URL_RE = /^[A-Za-z0-9_-]*={0,2}$/;

const HMAC_HASH: Record<HmacAlgorithm, 'SHA-256' | 'SHA-384' | 'SHA-512'> = {
  HS256: 'SHA-256',
  HS384: 'SHA-384',
  HS512: 'SHA-512'
};

const RSA_PKCS_HASH: Record<RsaPkcsAlgorithm, 'SHA-256' | 'SHA-384' | 'SHA-512'> = {
  RS256: 'SHA-256',
  RS384: 'SHA-384',
  RS512: 'SHA-512'
};

const RSA_PSS_SPEC: Record<RsaPssAlgorithm, { hash: 'SHA-256' | 'SHA-384' | 'SHA-512'; saltLength: number }> = {
  PS256: { hash: 'SHA-256', saltLength: 32 },
  PS384: { hash: 'SHA-384', saltLength: 48 },
  PS512: { hash: 'SHA-512', saltLength: 64 }
};

const ECDSA_SPEC: Record<EcdsaAlgorithm, { hash: 'SHA-256' | 'SHA-384' | 'SHA-512'; namedCurve: 'P-256' | 'P-384' | 'P-521' }> = {
  ES256: { hash: 'SHA-256', namedCurve: 'P-256' },
  ES384: { hash: 'SHA-384', namedCurve: 'P-384' },
  ES512: { hash: 'SHA-512', namedCurve: 'P-521' }
};

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: true });

export function isHmacAlgorithm(alg: string): alg is HmacAlgorithm {
  return alg === 'HS256' || alg === 'HS384' || alg === 'HS512';
}

export function isRsaPkcsAlgorithm(alg: string): alg is RsaPkcsAlgorithm {
  return alg === 'RS256' || alg === 'RS384' || alg === 'RS512';
}

export function isRsaPssAlgorithm(alg: string): alg is RsaPssAlgorithm {
  return alg === 'PS256' || alg === 'PS384' || alg === 'PS512';
}

export function isEcdsaAlgorithm(alg: string): alg is EcdsaAlgorithm {
  return alg === 'ES256' || alg === 'ES384' || alg === 'ES512';
}

export function isAsymmetricAlgorithm(alg: string): alg is AsymmetricAlgorithm {
  return isRsaPkcsAlgorithm(alg) || isRsaPssAlgorithm(alg) || isEcdsaAlgorithm(alg);
}

export function isSupportedAlgorithm(alg: string): alg is JwtAlgorithm {
  return (SUPPORTED_ALGORITHMS as readonly string[]).includes(alg);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function exceedsMaxDepth(root: unknown, maxDepth: number): boolean {
  const stack: Array<{ value: unknown; depth: number }> = [{ value: root, depth: 1 }];
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current.depth > maxDepth) return true;
    if (current.value && typeof current.value === 'object') {
      if (Array.isArray(current.value)) {
        for (const item of current.value) {
          stack.push({ value: item, depth: current.depth + 1 });
        }
      } else {
        for (const key of Object.keys(current.value)) {
          stack.push({
            value: (current.value as Record<string, unknown>)[key],
            depth: current.depth + 1
          });
        }
      }
    }
  }
  return false;
}

export function base64UrlEncodeBytes(bytes: Uint8Array): string {
  // Chunk to avoid call-stack overflow when spreading large byte arrays.
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlEncodeText(text: string): string {
  return base64UrlEncodeBytes(textEncoder.encode(text));
}

export function base64UrlDecodeToBytes(segment: string): Uint8Array {
  if (!BASE64URL_RE.test(segment) || segment.length % 4 === 1) {
    throw new Error('Invalid Base64URL encoding');
  }
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (base64.length % 4)) % 4;
  const padded = base64 + '='.repeat(padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function base64UrlDecodeText(segment: string): string {
  return textDecoder.decode(base64UrlDecodeToBytes(segment));
}

/** Strip optional Authorization `Bearer ` prefix and surrounding whitespace. */
export function normalizeTokenInput(raw: string): string {
  const trimmed = raw.trim();
  const bearerMatch = /^Bearer\s+(.+)$/i.exec(trimmed);
  return bearerMatch ? bearerMatch[1].trim() : trimmed;
}

export function parseJsonObject(text: string): { ok: true; value: Record<string, unknown> } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  if (!isPlainObject(parsed)) {
    return { ok: false, error: 'Expected JSON object' };
  }
  if (exceedsMaxDepth(parsed, MAX_JSON_DEPTH)) {
    return { ok: false, error: `Nesting exceeds ${MAX_JSON_DEPTH} levels` };
  }
  return { ok: true, value: parsed };
}

export function decodeJwtToken(rawToken: string): DecodeJwtResult {
  const token = normalizeTokenInput(rawToken);
  if (!token) {
    return { ok: false, key: 'tools.jwt.statusEmptyToken' };
  }

  if (textEncoder.encode(token).length > MAX_JWT_BYTES) {
    return {
      ok: false,
      key: 'tools.jwt.statusSizeLimit',
      params: { size: Math.round(MAX_JWT_BYTES / 1024) }
    };
  }

  if (/\s/.test(token)) {
    return { ok: false, key: 'tools.jwt.statusInvalidFormat' };
  }

  const parts = token.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1]) {
    return { ok: false, key: 'tools.jwt.statusInvalidFormat' };
  }

  const [rawHeader, rawPayload, rawSignature] = parts;

  let headerText: string;
  try {
    headerText = base64UrlDecodeText(rawHeader);
  } catch {
    return { ok: false, key: 'tools.jwt.statusInvalidHeaderBase64' };
  }

  const parsedHeader = parseJsonObject(headerText);
  if (!parsedHeader.ok) {
    return { ok: false, key: 'tools.jwt.statusInvalidHeaderJson', params: { error: parsedHeader.error } };
  }

  let payloadText: string;
  try {
    payloadText = base64UrlDecodeText(rawPayload);
  } catch {
    return { ok: false, key: 'tools.jwt.statusInvalidPayloadBase64' };
  }

  const parsedPayload = parseJsonObject(payloadText);
  if (!parsedPayload.ok) {
    return { ok: false, key: 'tools.jwt.statusInvalidPayloadJson', params: { error: parsedPayload.error } };
  }

  if (rawSignature && (!BASE64URL_RE.test(rawSignature) || rawSignature.length % 4 === 1)) {
    return { ok: false, key: 'tools.jwt.statusInvalidSignatureBase64' };
  }

  const header = parsedHeader.value;
  const payload = parsedPayload.value;
  const algorithm = typeof header['alg'] === 'string' && header['alg'] ? header['alg'] : 'none';
  const type = typeof header['typ'] === 'string' && header['typ'] ? header['typ'] : 'JWT';

  return {
    ok: true,
    data: {
      rawHeader,
      rawPayload,
      rawSignature,
      signingInput: `${rawHeader}.${rawPayload}`,
      header,
      payload,
      headerJson: JSON.stringify(header, null, 2),
      payloadJson: JSON.stringify(payload, null, 2),
      algorithm,
      type
    }
  };
}

function getSecretBytes(secret: string, isBase64: boolean): Uint8Array {
  if (!isBase64) {
    return textEncoder.encode(secret);
  }
  const cleaned = secret.trim().replace(/\s+/g, '');
  return base64UrlDecodeToBytes(cleaned);
}

function pemToDerBytes(pem: string, expectedLabel: 'PUBLIC KEY' | 'PRIVATE KEY'): Uint8Array {
  const trimmed = pem.trim();
  if (/-----BEGIN RSA (PUBLIC|PRIVATE) KEY-----/i.test(trimmed) || /-----BEGIN EC PRIVATE KEY-----/i.test(trimmed)) {
    throw new Error('PKCS1_UNSUPPORTED');
  }
  const headerRe = new RegExp(`-----BEGIN ${expectedLabel}-----([\\s\\S]+?)-----END ${expectedLabel}-----`);
  const match = headerRe.exec(trimmed);
  const body = match ? match[1] : trimmed;
  const cleaned = body.replace(/\s+/g, '');
  if (!cleaned) {
    throw new Error('INVALID_KEY');
  }
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function parseJwk(raw: string): JsonWebKey | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('{')) return null;
  const parsed = JSON.parse(trimmed) as unknown;
  if (!isPlainObject(parsed) || typeof parsed['kty'] !== 'string') {
    throw new Error('INVALID_KEY');
  }
  return parsed as JsonWebKey;
}

function importParamsForAsymmetric(alg: AsymmetricAlgorithm): RsaHashedImportParams | EcKeyImportParams {
  if (isRsaPkcsAlgorithm(alg)) {
    return { name: 'RSASSA-PKCS1-v1_5', hash: RSA_PKCS_HASH[alg] };
  }
  if (isRsaPssAlgorithm(alg)) {
    return { name: 'RSA-PSS', hash: RSA_PSS_SPEC[alg].hash };
  }
  return { name: 'ECDSA', namedCurve: ECDSA_SPEC[alg].namedCurve };
}

function signVerifyParamsForAsymmetric(alg: AsymmetricAlgorithm): AlgorithmIdentifier | RsaPssParams | EcdsaParams {
  if (isRsaPkcsAlgorithm(alg)) {
    return { name: 'RSASSA-PKCS1-v1_5' };
  }
  if (isRsaPssAlgorithm(alg)) {
    return { name: 'RSA-PSS', saltLength: RSA_PSS_SPEC[alg].saltLength };
  }
  return { name: 'ECDSA', hash: ECDSA_SPEC[alg].hash };
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

async function importAsymmetricKey(
  alg: AsymmetricAlgorithm,
  keyMaterial: string,
  usage: 'sign' | 'verify'
): Promise<CryptoKey> {
  const importAlg = importParamsForAsymmetric(alg);
  const jwk = parseJwk(keyMaterial);
  if (jwk) {
    return crypto.subtle.importKey('jwk', jwk, importAlg, false, [usage]);
  }
  const format = usage === 'verify' ? 'spki' : 'pkcs8';
  const label = usage === 'verify' ? 'PUBLIC KEY' : 'PRIVATE KEY';
  const der = pemToDerBytes(keyMaterial, label);
  return crypto.subtle.importKey(format, toArrayBuffer(der), importAlg, false, [usage]);
}

function getSubtle(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('WEB_CRYPTO_UNAVAILABLE');
  }
  return subtle;
}

export async function verifyJwtSignature(
  decoded: DecodedJwt,
  keyMaterial: string,
  secretIsBase64: boolean
): Promise<{ state: JwtVerifyState; errorKey?: string }> {
  const alg = decoded.algorithm;

  if (alg === 'none') {
    return { state: 'unsecured' };
  }

  if (!isSupportedAlgorithm(alg)) {
    return { state: 'unsupported', errorKey: 'tools.jwt.statusUnsupportedAlg' };
  }

  if (!decoded.rawSignature) {
    return { state: 'invalid' };
  }

  if (!keyMaterial.trim()) {
    return { state: 'idle' };
  }

  try {
    const subtle = getSubtle();
    const signatureBytes = base64UrlDecodeToBytes(decoded.rawSignature);
    const dataBytes = textEncoder.encode(decoded.signingInput);

    if (isHmacAlgorithm(alg)) {
      const secretBytes = getSecretBytes(keyMaterial, secretIsBase64);
      if (secretBytes.length === 0) {
        return { state: 'idle' };
      }
      const key = await subtle.importKey(
        'raw',
        toArrayBuffer(secretBytes),
        { name: 'HMAC', hash: HMAC_HASH[alg] },
        false,
        ['verify']
      );
      const valid = await subtle.verify('HMAC', key, toArrayBuffer(signatureBytes), toArrayBuffer(dataBytes));
      return { state: valid ? 'valid' : 'invalid' };
    }

    if (!isAsymmetricAlgorithm(alg)) {
      return { state: 'unsupported', errorKey: 'tools.jwt.statusUnsupportedAlg' };
    }

    const key = await importAsymmetricKey(alg, keyMaterial, 'verify');
    const valid = await subtle.verify(
      signVerifyParamsForAsymmetric(alg),
      key,
      toArrayBuffer(signatureBytes),
      toArrayBuffer(dataBytes)
    );
    return { state: valid ? 'valid' : 'invalid' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'PKCS1_UNSUPPORTED') {
      return { state: 'invalid', errorKey: 'tools.jwt.statusPkcs1Unsupported' };
    }
    if (msg === 'WEB_CRYPTO_UNAVAILABLE') {
      return { state: 'unsupported', errorKey: 'tools.jwt.statusWebCryptoUnavailable' };
    }
    return { state: 'invalid', errorKey: 'tools.jwt.statusInvalidKey' };
  }
}

export async function signJwtToken(
  headerObj: Record<string, unknown>,
  payloadObj: Record<string, unknown>,
  alg: JwtAlgorithm,
  keyMaterial: string,
  secretIsBase64: boolean
): Promise<SignJwtResult> {
  const headerToSign: Record<string, unknown> = { ...headerObj, alg };
  const headerPart = base64UrlEncodeText(JSON.stringify(headerToSign));
  const payloadPart = base64UrlEncodeText(JSON.stringify(payloadObj));
  const signingInput = `${headerPart}.${payloadPart}`;

  if (alg === 'none') {
    return {
      ok: true,
      data: {
        token: `${signingInput}.`,
        headerPart,
        payloadPart,
        signaturePart: ''
      }
    };
  }

  if (!keyMaterial.trim()) {
    return {
      ok: false,
      key: isHmacAlgorithm(alg) ? 'tools.jwt.statusSecretRequired' : 'tools.jwt.statusPrivateKeyRequired'
    };
  }

  try {
    const subtle = getSubtle();
    const dataBytes = textEncoder.encode(signingInput);
    let sigBuffer: ArrayBuffer;

    if (isHmacAlgorithm(alg)) {
      let secretBytes: Uint8Array;
      try {
        secretBytes = getSecretBytes(keyMaterial, secretIsBase64);
      } catch {
        return { ok: false, key: 'tools.jwt.statusInvalidSecretBase64' };
      }
      if (secretBytes.length === 0) {
        return { ok: false, key: 'tools.jwt.statusSecretRequired' };
      }
      const key = await subtle.importKey(
        'raw',
        toArrayBuffer(secretBytes),
        { name: 'HMAC', hash: HMAC_HASH[alg] },
        false,
        ['sign']
      );
      sigBuffer = await subtle.sign('HMAC', key, toArrayBuffer(dataBytes));
    } else {
      const key = await importAsymmetricKey(alg, keyMaterial, 'sign');
      sigBuffer = await subtle.sign(signVerifyParamsForAsymmetric(alg), key, toArrayBuffer(dataBytes));
    }

    const signaturePart = base64UrlEncodeBytes(new Uint8Array(sigBuffer));
    return {
      ok: true,
      data: {
        token: `${signingInput}.${signaturePart}`,
        headerPart,
        payloadPart,
        signaturePart
      }
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'PKCS1_UNSUPPORTED') {
      return { ok: false, key: 'tools.jwt.statusPkcs1Unsupported' };
    }
    if (msg === 'WEB_CRYPTO_UNAVAILABLE') {
      return { ok: false, key: 'tools.jwt.statusWebCryptoUnavailable' };
    }
    return { ok: false, key: 'tools.jwt.statusInvalidKey' };
  }
}

export function generateRandomHmacSecret(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return base64UrlEncodeBytes(bytes);
}

function derToPem(buffer: ArrayBuffer, label: 'PUBLIC KEY' | 'PRIVATE KEY'): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(binary);
  const lines = b64.match(/.{1,64}/g)?.join('\n') ?? b64;
  return `-----BEGIN ${label}-----\n${lines}\n-----END ${label}-----`;
}

export async function generateAsymmetricKeyPair(
  alg: AsymmetricAlgorithm
): Promise<{ privateKeyPem: string; publicKeyPem: string }> {
  const subtle = getSubtle();
  let keyPair: CryptoKeyPair;

  if (isRsaPkcsAlgorithm(alg)) {
    keyPair = await subtle.generateKey(
      {
        name: 'RSASSA-PKCS1-v1_5',
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: RSA_PKCS_HASH[alg]
      },
      true,
      ['sign', 'verify']
    );
  } else if (isRsaPssAlgorithm(alg)) {
    keyPair = await subtle.generateKey(
      {
        name: 'RSA-PSS',
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: RSA_PSS_SPEC[alg].hash
      },
      true,
      ['sign', 'verify']
    );
  } else {
    keyPair = await subtle.generateKey(
      {
        name: 'ECDSA',
        namedCurve: ECDSA_SPEC[alg].namedCurve
      },
      true,
      ['sign', 'verify']
    );
  }

  const [privateDer, publicDer] = await Promise.all([
    subtle.exportKey('pkcs8', keyPair.privateKey),
    subtle.exportKey('spki', keyPair.publicKey)
  ]);

  return {
    privateKeyPem: derToPem(privateDer, 'PRIVATE KEY'),
    publicKeyPem: derToPem(publicDer, 'PUBLIC KEY')
  };
}

const REGISTERED_CLAIM_DEFS: ReadonlyArray<{ key: string; labelKey: string; isTime?: boolean }> = [
  { key: 'iss', labelKey: 'tools.jwt.claim.iss' },
  { key: 'sub', labelKey: 'tools.jwt.claim.sub' },
  { key: 'aud', labelKey: 'tools.jwt.claim.aud' },
  { key: 'jti', labelKey: 'tools.jwt.claim.jti' },
  { key: 'iat', labelKey: 'tools.jwt.claim.iat', isTime: true },
  { key: 'nbf', labelKey: 'tools.jwt.claim.nbf', isTime: true },
  { key: 'exp', labelKey: 'tools.jwt.claim.exp', isTime: true }
];

export function extractRegisteredClaims(
  payload: Record<string, unknown>,
  formatDate: (d: Date) => string,
  nowSec = Math.floor(Date.now() / 1000)
): JwtClaimRow[] {
  const rows: JwtClaimRow[] = [];

  for (const def of REGISTERED_CLAIM_DEFS) {
    if (!(def.key in payload) || payload[def.key] === undefined) continue;
    const rawValue = payload[def.key];
    const raw = typeof rawValue === 'string' ? rawValue : JSON.stringify(rawValue);

    if (def.isTime && typeof rawValue === 'number' && Number.isFinite(rawValue)) {
      const date = new Date(rawValue * 1000);
      if (!Number.isNaN(date.getTime())) {
        let status: JwtClaimRow['status'];
        if (def.key === 'exp') {
          status = rawValue <= nowSec ? 'expired' : 'valid';
        } else if (def.key === 'nbf') {
          status = rawValue > nowSec ? 'notYet' : 'valid';
        }
        rows.push({
          key: def.key,
          labelKey: def.labelKey,
          raw,
          formatted: formatDate(date),
          iso: date.toISOString(),
          status
        });
        continue;
      }
    }

    rows.push({
      key: def.key,
      labelKey: def.labelKey,
      raw
    });
  }

  return rows;
}
