import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { signRequest, verifySignature, type VerifyOptions } from '../server/src/hmac.js';
import type { Pair, ProviderSetting } from '../shared/types.js';

const secret = 'test-secret';
const body = Buffer.from('{"amount": 4200}');
const receivedAt = new Date('2026-01-01T00:00:00Z');
const options: VerifyOptions = { provider: 'auto', header: 'x-signature', secret, receivedAt };
const hex = createHmac('sha256', secret).update(body).digest('hex');
const base64 = createHmac('sha256', secret).update(body).digest('base64');

describe('generic HMAC-SHA256', () => {
  it.each([hex, `sha256=${hex}`, base64])('accepts %s', (value) => {
    expect(verifySignature([['X-Signature', value]], body, options).status).toBe('valid');
  });

  it.each(['0'.repeat(64), 'garbage', 'sha256=', hex.slice(0, 40)])('rejects "%s"', (value) => {
    expect(verifySignature([['X-Signature', value]], body, options).status).toBe('invalid');
  });

  it('is bound to the raw bytes, not to the JSON value', () => {
    const reformatted = Buffer.from('{"amount":4200}');
    expect(verifySignature([['x-signature', hex]], reformatted, options).status).toBe('invalid');
  });

  it('reports a missing header', () => {
    expect(verifySignature([], body, options).status).toBe('missing');
  });

  it('reports a signature it cannot check without a secret', () => {
    expect(verifySignature([['x-signature', hex]], body, { ...options, secret: null }).status).toBe('unconfigured');
  });

  it('uses a custom header name', () => {
    const custom = { ...options, header: 'X-Acme-Sig' };
    expect(verifySignature([['x-acme-sig', hex]], body, custom).status).toBe('valid');
  });
});

describe('GitHub preset', () => {
  it('is auto-detected and requires the sha256= prefix', () => {
    const valid = verifySignature([['X-Hub-Signature-256', `sha256=${hex}`]], body, options);
    expect(valid).toMatchObject({ status: 'valid', provider: 'github' });
    expect(verifySignature([['X-Hub-Signature-256', hex]], body, options).status).toBe('invalid');
  });

  it('matches the vector published in the GitHub docs', () => {
    const header = 'sha256=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17';
    const result = verifySignature([['x-hub-signature-256', header]], Buffer.from('Hello, World!'), {
      ...options,
      secret: "It's a Secret to Everybody",
    });
    expect(result.status).toBe('valid');
  });
});

const sign = (provider: ProviderSetting, at = receivedAt, headers: Pair[] = [], key = secret) =>
  signRequest(headers, body, { provider, header: 'x-signature', secret: key }, at);
const stale = new Date(receivedAt.getTime() - 600_000);

describe('other HMAC algorithms', () => {
  it.each(['sha1', 'sha512'])('detects %s by prefix or by length, in hex and base64', (algorithm) => {
    const mac = createHmac(algorithm, secret).update(body);
    const bytes = mac.digest();
    for (const value of [bytes.toString('hex'), `${algorithm}=${bytes.toString('hex')}`, bytes.toString('base64')]) {
      expect(verifySignature([['x-signature', value]], body, options).status).toBe('valid');
    }
  });

  it('finds common header names on its own', () => {
    expect(verifySignature([['X-Webhook-Signature', hex]], body, options).status).toBe('valid');
  });

  it('re-signs in the format the sender used', () => {
    const original = createHmac('sha512', secret).update(body).digest('base64');
    expect(sign('generic', receivedAt, [['x-signature', original]])).toEqual([['x-signature', original]]);
  });
});

describe.each([
  ['stripe', 'stripe'],
  ['slack', 'slack'],
  ['standard', 'standard'],
] as const)('%s preset', (_name, provider) => {
  it('is auto-detected, accepts a fresh signature and rejects a stale one', () => {
    expect(verifySignature(sign(provider), body, options)).toMatchObject({ status: 'valid', provider });
    expect(verifySignature(sign(provider, stale), body, options).status).toBe('invalid');
  });

  it('rejects another secret', () => {
    expect(verifySignature(sign(provider, receivedAt, [], 'other'), body, options).status).toBe('invalid');
  });
});

describe('Standard Webhooks secrets', () => {
  it('decodes whsec_ keys', () => {
    const key = `whsec_${Buffer.from('raw-key-bytes').toString('base64')}`;
    const headers = sign('standard', receivedAt, [], key);
    const id = headers[0]![1];
    const expected = createHmac('sha256', 'raw-key-bytes').update(`${id}.${headers[1]![1]}.`).update(body).digest('base64');
    expect(headers[2]![1]).toBe(`v1,${expected}`);
    expect(verifySignature(headers, body, { ...options, secret: key }).status).toBe('valid');
  });
});

describe('Stripe-style details', () => {
  it('accepts any of several v1 values, as during secret rotation', () => {
    const [[name, value]] = sign('stripe') as [Pair];
    const rotated = value.replace(',v1=', `,v1=${'0'.repeat(64)},v1=`);
    expect(verifySignature([[name, rotated]], body, options).status).toBe('valid');
  });

  it.each(['v1=abc', 't=abc,v1=abc', 'nonsense'])('rejects the malformed value "%s"', (value) => {
    expect(verifySignature([['stripe-signature', value]], body, options).status).toBe('invalid');
  });
});

describe('Shopify and token presets', () => {
  it('verifies Shopify base64 signatures', () => {
    expect(verifySignature([['X-Shopify-Hmac-Sha256', base64]], body, options)).toMatchObject({
      status: 'valid',
      provider: 'shopify',
    });
  });

  it.each(['x-gitlab-token', 'asaas-access-token'])('compares the token in %s', (header) => {
    expect(verifySignature([[header, secret]], body, options)).toMatchObject({ status: 'valid', provider: 'token' });
    expect(verifySignature([[header, 'wrong']], body, options).status).toBe('invalid');
  });

  it('never copies the secret into a re-signed request', () => {
    expect(sign('token', receivedAt, [['x-gitlab-token', 'old']])).toEqual([]);
  });
});
