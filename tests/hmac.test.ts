import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { signBody, verifySignature, type VerifyOptions } from '../server/src/hmac.js';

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

describe('Stripe-style preset', () => {
  it('accepts a fresh signature and rejects a stale one', () => {
    const fresh = signBody('stripe', 'x-signature', secret, body, receivedAt);
    expect(verifySignature([fresh], body, options)).toMatchObject({ status: 'valid', provider: 'stripe' });

    const stale = signBody('stripe', 'x-signature', secret, body, new Date(receivedAt.getTime() - 600_000));
    expect(verifySignature([stale], body, options).status).toBe('invalid');
  });

  it('accepts any of several v1 values, as during secret rotation', () => {
    const [name, value] = signBody('stripe', 'x-signature', secret, body, receivedAt);
    const rotated = value.replace(',v1=', `,v1=${'0'.repeat(64)},v1=`);
    expect(verifySignature([[name, rotated]], body, options).status).toBe('valid');
  });

  it.each(['v1=abc', 't=abc,v1=abc', 'nonsense'])('rejects the malformed value "%s"', (value) => {
    expect(verifySignature([['stripe-signature', value]], body, options).status).toBe('invalid');
  });
});
