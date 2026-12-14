import { afterEach, describe, expect, it } from 'vitest';
import { verifySignature } from '../server/src/hmac.js';
import type { ReplayRecord } from '../shared/types.js';
import { send, startApp, startTarget } from './helpers.js';

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

async function setup(respond: Parameters<typeof startTarget>[0], config: Parameters<typeof startApp>[0] = {}) {
  const target = await startTarget(respond);
  const server = await startApp(config);
  cleanups.push(target.close, server.close);
  const capture = async (body: Buffer | string, headers = {}) => {
    const reply = await send(`${server.base}/hook/orders`, { method: 'POST', headers, body });
    return (JSON.parse(reply.body) as { id: string }).id;
  };
  const replay = (id: string, input: object) =>
    server.api<ReplayRecord>(`/api/events/${id}/replay`, 'POST', { url: target.url, ...input });
  return { target, server, capture, replay };
}

describe('replay', () => {
  it('sends the original bytes and headers, and records the response', async () => {
    const { target, server, capture, replay } = await setup((response) => {
      response.writeHead(201, { 'x-from': 'target' });
      response.end('created');
    });
    const raw = Buffer.from([0xff, 0x00, 0x0d, 0x0a, 0x7b]);
    const id = await capture(raw, { 'X-Event-Id': 'abc', host: 'public.example.test' });

    // /api is host-checked, /hook is not: that is what lets a tunnel deliver webhooks.
    const { json } = await replay(id, {});

    expect(target.received[0]!.body.equals(raw)).toBe(true);
    expect(target.received[0]!.headers).toContainEqual(['X-Event-Id', 'abc']);
    expect(target.received[0]!.headers).not.toContainEqual(['host', 'public.example.test']);
    expect(json.response).toMatchObject({ status: 201, body: 'created' });
    expect(json.edited).toBe(false);
    expect(json.latencyMs).toBeGreaterThanOrEqual(0);
    expect((await server.events())[0]).toMatchObject({ lastStatus: 201, replayCount: 1 });
  });

  it('applies edits and re-signs the new body', async () => {
    const { target, capture, replay } = await setup((response) => response.end('ok'), { secret: 's3cret' });
    const id = await capture('{"amount":1}', { 'x-hub-signature-256': 'sha256=stale' });

    const { json } = await replay(id, { method: 'PUT', bodyText: '{"amount":2}', resign: true });

    const sent = target.received[0]!;
    expect(sent.method).toBe('PUT');
    expect(sent.body.toString()).toBe('{"amount":2}');
    const check = verifySignature(sent.headers, sent.body, {
      provider: 'github',
      header: 'x-signature',
      secret: 's3cret',
      receivedAt: new Date(),
    });
    expect(check.status).toBe('valid');
    expect(json).toMatchObject({ edited: true, resigned: true });
  });

  it('does not follow redirects', async () => {
    const { target, capture, replay } = await setup((response) => {
      response.writeHead(302, { location: 'http://127.0.0.1:1/elsewhere' });
      response.end();
    });
    const { json } = await replay(await capture('{}'), {});
    expect(json.response?.status).toBe(302);
    expect(target.received).toHaveLength(1);
  });

  it('reports a timeout as a failed delivery', async () => {
    const { server, capture, replay } = await setup(() => {}, { replayTimeoutMs: 100 });
    const { json } = await replay(await capture('{}'), {});
    expect(json.response).toBeNull();
    expect(json.error).toContain('100 ms');
    expect((await server.events())[0]!.lastStatus).toBe(0);
  });

  it('refuses non-HTTP destinations', async () => {
    const { capture, replay } = await setup((response) => response.end());
    const { status } = await replay(await capture('{}'), { url: 'file:///etc/passwd' });
    expect(status).toBe(400);
  });
});
