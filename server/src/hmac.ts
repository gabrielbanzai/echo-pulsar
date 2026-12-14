import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Pair, Provider, ProviderSetting, VerifyResult } from '../../shared/types.js';

export const TIMESTAMP_TOLERANCE_SECONDS = 300;

export interface VerifyOptions {
  provider: ProviderSetting;
  /** Header used by the generic and token presets. */
  header: string;
  secret: string | null;
  /** When the request arrived; signed timestamps are judged against this, not against "now". */
  receivedAt: Date;
}

/** Headers that carry the shared secret itself instead of a signature. */
const TOKEN_HEADERS = ['x-gitlab-token', 'asaas-access-token', 'x-telegram-bot-api-secret-token'];
/** Also tried by the auto preset when the configured generic header is absent. */
const COMMON_HEADERS = ['x-signature-256', 'x-webhook-signature', 'x-hub-signature'];

type Algorithm = 'sha1' | 'sha256' | 'sha512';
const DIGEST_BYTES: Record<Algorithm, number> = { sha1: 20, sha256: 32, sha512: 64 };

export function findHeader(headers: Pair[], name: string): string | undefined {
  const wanted = name.toLowerCase();
  return headers.find(([key]) => key.toLowerCase() === wanted)?.[1];
}

const has = (headers: Pair[], name: string) => findHeader(headers, name) !== undefined;

export function detectProvider(headers: Pair[], setting: ProviderSetting): Provider {
  if (setting !== 'auto') return setting;
  if (has(headers, 'x-hub-signature-256')) return 'github';
  if (has(headers, 'stripe-signature')) return 'stripe';
  if (has(headers, 'x-slack-signature')) return 'slack';
  if (has(headers, 'x-shopify-hmac-sha256')) return 'shopify';
  if (has(headers, 'webhook-signature') || has(headers, 'svix-signature')) return 'standard';
  if (TOKEN_HEADERS.some((name) => has(headers, name))) return 'token';
  return 'generic';
}

/** The header that holds the signature (or token) for this request. */
export function headerFor(provider: Provider, headers: Pair[], configured: string): string {
  const generic = configured.toLowerCase();
  switch (provider) {
    case 'github':
      return 'x-hub-signature-256';
    case 'stripe':
      return 'stripe-signature';
    case 'slack':
      return 'x-slack-signature';
    case 'shopify':
      return 'x-shopify-hmac-sha256';
    case 'standard':
      return has(headers, 'svix-signature') ? 'svix-signature' : 'webhook-signature';
    case 'token':
      return TOKEN_HEADERS.find((name) => has(headers, name)) ?? generic;
    case 'generic':
      if (has(headers, generic)) return generic;
      return COMMON_HEADERS.find((name) => has(headers, name)) ?? generic;
  }
}

function digest(algorithm: Algorithm, key: string | Buffer, ...chunks: (string | Buffer)[]): Buffer {
  const hmac = createHmac(algorithm, key);
  for (const chunk of chunks) hmac.update(chunk);
  return hmac.digest();
}

function sameBytes(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Reads "sha256=<hex>", bare hex or base64; the algorithm follows from the prefix or the length. */
function parseSignature(value: string): { algorithm: Algorithm; encoding: 'hex' | 'base64'; bytes: Buffer } | null {
  const prefixed = /^(sha1|sha256|sha512)=(.*)$/i.exec(value);
  const candidate = prefixed ? prefixed[2]! : value;
  const declared = prefixed?.[1]!.toLowerCase() as Algorithm | undefined;
  const encoding = /^([0-9a-f]{40}|[0-9a-f]{64}|[0-9a-f]{128})$/i.test(candidate) ? 'hex' : 'base64';
  if (encoding === 'base64' && !/^[A-Za-z0-9+/_-]+={0,2}$/.test(candidate)) return null;
  const bytes = Buffer.from(candidate, encoding);
  const algorithm = declared ?? (Object.keys(DIGEST_BYTES) as Algorithm[]).find((name) => DIGEST_BYTES[name] === bytes.length);
  return algorithm && DIGEST_BYTES[algorithm] === bytes.length ? { algorithm, encoding, bytes } : null;
}

/** Standard Webhooks secrets are "whsec_<base64 key>"; anything else is used as written. */
function standardKey(secret: string): string | Buffer {
  return secret.startsWith('whsec_') ? Buffer.from(secret.slice('whsec_'.length), 'base64') : secret;
}

export function verifySignature(headers: Pair[], rawBody: Buffer, options: VerifyOptions): VerifyResult {
  const provider = detectProvider(headers, options.provider);
  const header = headerFor(provider, headers, options.header);
  const result = (status: VerifyResult['status'], detail: string): VerifyResult => ({
    status,
    provider,
    header,
    detail,
  });
  const mismatch = () => result('invalid', 'The signature does not match the raw body.');

  const value = findHeader(headers, header)?.trim();
  if (!value) return result('missing', `The request has no "${header}" header.`);
  const { secret } = options;
  if (!secret) return result('unconfigured', 'Set a signing secret to verify this request.');

  /** A matching signature still fails when it was signed too long before it arrived. */
  const timely = (timestamp: string) => {
    const age = Math.abs(options.receivedAt.getTime() / 1000 - Number(timestamp));
    return age > TIMESTAMP_TOLERANCE_SECONDS
      ? result(
          'invalid',
          `The signature matches, but the timestamp is ${Math.round(age)}s off (limit ${TIMESTAMP_TOLERANCE_SECONDS}s).`,
        )
      : result('valid', 'Signature and timestamp match.');
  };

  switch (provider) {
    case 'token':
      return sameBytes(Buffer.from(value), Buffer.from(secret))
        ? result('valid', 'The token matches.')
        : result('invalid', 'The token differs from the configured secret.');

    case 'stripe': {
      const fields = value.split(',').map((part) => {
        const [key = '', ...rest] = part.split('=');
        return [key.trim(), rest.join('=').trim()] as const;
      });
      const timestamp = fields.find(([key]) => key === 't')?.[1];
      const signatures = fields.filter(([key]) => key === 'v1').map(([, signature]) => signature);
      if (!timestamp || !/^\d+$/.test(timestamp) || signatures.length === 0) {
        return result('invalid', 'Malformed Stripe signature: expected "t=<unix>,v1=<hex>".');
      }
      const expected = digest('sha256', secret, `${timestamp}.`, rawBody);
      return signatures.some((signature) => sameBytes(Buffer.from(signature, 'hex'), expected))
        ? timely(timestamp)
        : mismatch();
    }

    case 'slack': {
      const timestamp = findHeader(headers, 'x-slack-request-timestamp')?.trim();
      if (!timestamp || !/^\d+$/.test(timestamp) || !value.startsWith('v0=')) {
        return result('invalid', 'Slack sends "v0=<hex>" together with x-slack-request-timestamp.');
      }
      const expected = digest('sha256', secret, `v0:${timestamp}:`, rawBody);
      return sameBytes(Buffer.from(value.slice(3), 'hex'), expected) ? timely(timestamp) : mismatch();
    }

    case 'standard': {
      const prefix = header.startsWith('svix') ? 'svix' : 'webhook';
      const id = findHeader(headers, `${prefix}-id`);
      const timestamp = findHeader(headers, `${prefix}-timestamp`)?.trim();
      if (!id || !timestamp || !/^\d+$/.test(timestamp)) {
        return result('invalid', `Missing "${prefix}-id" or "${prefix}-timestamp".`);
      }
      const expected = digest('sha256', standardKey(secret), `${id}.${timestamp}.`, rawBody);
      const signatures = value.split(' ').filter((part) => part.startsWith('v1,'));
      return signatures.some((part) => sameBytes(Buffer.from(part.slice(3), 'base64'), expected))
        ? timely(timestamp)
        : mismatch();
    }

    case 'github':
      if (!value.startsWith('sha256=')) return result('invalid', 'GitHub signatures start with "sha256=".');
      return sameBytes(Buffer.from(value.slice(7), 'hex'), digest('sha256', secret, rawBody))
        ? result('valid', 'HMAC matches the raw body.')
        : mismatch();

    case 'shopify':
    case 'generic': {
      const signature = parseSignature(value);
      if (!signature) return result('invalid', 'Not a recognizable HMAC signature (hex or base64).');
      return sameBytes(signature.bytes, digest(signature.algorithm, secret, rawBody))
        ? result('valid', `HMAC-${signature.algorithm.toUpperCase()} matches the raw body.`)
        : mismatch();
    }
  }
}

/**
 * The headers a provider would send for this body, to be replaced in the request.
 * Token providers need none: re-sending the original header is already correct,
 * and writing the secret into the history is exactly what must not happen.
 */
export function signRequest(
  headers: Pair[],
  rawBody: Buffer,
  options: { provider: ProviderSetting; header: string; secret: string },
  now = new Date(),
): Pair[] {
  const provider = detectProvider(headers, options.provider);
  const header = headerFor(provider, headers, options.header);
  const { secret } = options;
  const timestamp = String(Math.floor(now.getTime() / 1000));

  switch (provider) {
    case 'token':
      return [];
    case 'stripe':
      return [[header, `t=${timestamp},v1=${digest('sha256', secret, `${timestamp}.`, rawBody).toString('hex')}`]];
    case 'slack':
      return [
        ['x-slack-request-timestamp', timestamp],
        [header, `v0=${digest('sha256', secret, `v0:${timestamp}:`, rawBody).toString('hex')}`],
      ];
    case 'standard': {
      const prefix = header.startsWith('svix') ? 'svix' : 'webhook';
      const id = findHeader(headers, `${prefix}-id`) ?? `msg_${randomUUID()}`;
      const signature = digest('sha256', standardKey(secret), `${id}.${timestamp}.`, rawBody).toString('base64');
      return [
        [`${prefix}-id`, id],
        [`${prefix}-timestamp`, timestamp],
        [header, `v1,${signature}`],
      ];
    }
    case 'shopify':
      return [[header, digest('sha256', secret, rawBody).toString('base64')]];
    case 'github':
      return [[header, `sha256=${digest('sha256', secret, rawBody).toString('hex')}`]];
    case 'generic': {
      // Keeps the algorithm, encoding and prefix the sender used.
      const value = findHeader(headers, header)?.trim() ?? '';
      const previous = parseSignature(value);
      const algorithm = previous?.algorithm ?? 'sha256';
      const encoding = previous?.encoding ?? 'hex';
      const prefix = !previous || /^sha\d+=/i.test(value) ? `${algorithm}=` : '';
      return [[header, `${prefix}${digest(algorithm, secret, rawBody).toString(encoding)}`]];
    }
  }
}
