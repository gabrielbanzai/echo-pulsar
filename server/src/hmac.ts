import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Pair, Provider, ProviderSetting, VerifyResult } from '../../shared/types.js';

export const STRIPE_TOLERANCE_SECONDS = 300;

export interface VerifyOptions {
  provider: ProviderSetting;
  /** Header used by the generic provider. */
  header: string;
  secret: string | null;
  /** When the request arrived; Stripe timestamps are judged against this, not against "now". */
  receivedAt: Date;
}

export function findHeader(headers: Pair[], name: string): string | undefined {
  const wanted = name.toLowerCase();
  return headers.find(([key]) => key.toLowerCase() === wanted)?.[1];
}

export function detectProvider(headers: Pair[], setting: ProviderSetting): Provider {
  if (setting !== 'auto') return setting;
  if (findHeader(headers, 'x-hub-signature-256') !== undefined) return 'github';
  if (findHeader(headers, 'stripe-signature') !== undefined) return 'stripe';
  return 'generic';
}

export function headerFor(provider: Provider, genericHeader: string): string {
  if (provider === 'github') return 'x-hub-signature-256';
  if (provider === 'stripe') return 'stripe-signature';
  return genericHeader.toLowerCase();
}

function digest(secret: string, ...chunks: (string | Buffer)[]): Buffer {
  const hmac = createHmac('sha256', secret);
  for (const chunk of chunks) hmac.update(chunk);
  return hmac.digest();
}

/** Constant-time comparison of a received signature (hex or base64) with the expected digest. */
function matches(candidate: string, expected: Buffer): boolean {
  let received: Buffer;
  if (/^[0-9a-f]{64}$/i.test(candidate)) received = Buffer.from(candidate, 'hex');
  else if (/^[A-Za-z0-9+/_-]{43}=?$/.test(candidate)) received = Buffer.from(candidate, 'base64');
  else return false;
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export function verifySignature(headers: Pair[], rawBody: Buffer, options: VerifyOptions): VerifyResult {
  const provider = detectProvider(headers, options.provider);
  const header = headerFor(provider, options.header);
  const result = (status: VerifyResult['status'], detail: string): VerifyResult => ({
    status,
    provider,
    header,
    detail,
  });

  const value = findHeader(headers, header)?.trim();
  if (!value) return result('missing', `The request has no "${header}" header.`);
  if (!options.secret) return result('unconfigured', 'Set a signing secret to verify this request.');

  if (provider === 'stripe') {
    const fields = value.split(',').map((part) => {
      const [key = '', ...rest] = part.split('=');
      return [key.trim(), rest.join('=').trim()] as const;
    });
    const timestamp = fields.find(([key]) => key === 't')?.[1];
    const signatures = fields.filter(([key]) => key === 'v1').map(([, signature]) => signature);
    if (!timestamp || !/^\d+$/.test(timestamp) || signatures.length === 0) {
      return result('invalid', 'Malformed Stripe signature: expected "t=<unix>,v1=<hex>".');
    }
    const expected = digest(options.secret, `${timestamp}.`, rawBody);
    if (!signatures.some((signature) => matches(signature, expected))) {
      return result('invalid', 'HMAC does not match the raw body.');
    }
    const age = Math.abs(options.receivedAt.getTime() / 1000 - Number(timestamp));
    if (age > STRIPE_TOLERANCE_SECONDS) {
      return result(
        'invalid',
        `HMAC matches, but the timestamp is ${Math.round(age)}s off (limit ${STRIPE_TOLERANCE_SECONDS}s).`,
      );
    }
    return result('valid', 'HMAC and timestamp match.');
  }

  if (provider === 'github' && !value.startsWith('sha256=')) {
    return result('invalid', 'GitHub signatures start with "sha256=".');
  }
  const candidate = value.startsWith('sha256=') ? value.slice('sha256='.length) : value;
  return matches(candidate, digest(options.secret, rawBody))
    ? result('valid', 'HMAC matches the raw body.')
    : result('invalid', 'HMAC does not match the raw body.');
}

/** Produces the signature header a provider would send for this body. */
export function signBody(
  provider: Provider,
  genericHeader: string,
  secret: string,
  rawBody: Buffer,
  now = new Date(),
): Pair {
  const header = headerFor(provider, genericHeader);
  if (provider === 'stripe') {
    const timestamp = Math.floor(now.getTime() / 1000);
    return [header, `t=${timestamp},v1=${digest(secret, `${timestamp}.`, rawBody).toString('hex')}`];
  }
  return [header, `sha256=${digest(secret, rawBody).toString('hex')}`];
}
