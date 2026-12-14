import { afterEach, describe, expect, it } from 'vitest';
import { send, startApp } from './helpers.js';

let server: Awaited<ReturnType<typeof startApp>>;
afterEach(() => server.close());

describe('webhook capture', () => {
  it('keeps the exact bytes, method, headers and query', async () => {
    server = await startApp();
    // Invalid UTF-8, a CRLF and irregular JSON spacing must all survive untouched.
    const raw = Buffer.from([0x7b, 0x20, 0x20, 0x0d, 0x0a, 0xff, 0x00, 0xc3, 0xa9, 0x7d]);

    const reply = await send(`${server.base}/hook/payments/v1?tag=a&tag=b`, {
      method: 'PATCH',
      headers: { 'content-type': 'not a valid media type', 'X-Custom-Id': ['1', '2'] },
      body: raw,
    });

    expect(reply.status).toBe(200);
    const [summary] = await server.events();
    const event = await server.event(summary!.id);
    expect(event.method).toBe('PATCH');
    expect(event.path).toBe('/hook/payments/v1');
    expect(event.query).toEqual([
      ['tag', 'a'],
      ['tag', 'b'],
    ]);
    expect(Buffer.from(event.bodyBase64, 'base64').equals(raw)).toBe(true);
    expect(event.bodyText).toBeNull();
    expect(event.headers).toContainEqual(['content-type', 'not a valid media type']);
    expect(event.headers.filter(([name]) => name === 'X-Custom-Id')).toHaveLength(2);
    expect(new Date(event.receivedAt).getTime()).not.toBeNaN();
  });

  it.each(['GET', 'DELETE', 'OPTIONS', 'PUT'])('captures %s requests with a body', async (method) => {
    server = await startApp();
    await send(`${server.base}/hook/any`, { method, body: 'payload' });
    const [summary] = await server.events();
    expect(summary).toMatchObject({ method, size: 7 });
  });

  it('rejects oversized bodies without storing them', async () => {
    server = await startApp({ maxBodyBytes: 10 });
    const reply = await send(`${server.base}/hook/big`, { method: 'POST', body: 'x'.repeat(100) });
    expect(reply.status).toBe(413);
    expect(await server.events()).toEqual([]);
  });

  it('answers the registration checks of Meta and Slack', async () => {
    server = await startApp();
    const meta = await send(`${server.base}/hook/meta?hub.mode=subscribe&hub.challenge=12345&hub.verify_token=x`);
    expect(meta).toMatchObject({ status: 200, body: '12345' });
    expect(meta.headers['content-type']).toContain('text/plain');

    const slack = await send(`${server.base}/hook/slack`, {
      method: 'POST',
      body: '{"type":"url_verification","challenge":"abc"}',
    });
    expect(JSON.parse(slack.body)).toEqual({ challenge: 'abc' });
    expect(await server.events()).toHaveLength(2);
  });

  it('names events from GitHub headers or the payload', async () => {
    server = await startApp();
    await send(`${server.base}/hook/a`, { method: 'POST', body: '{"type":"invoice.paid"}' });
    await send(`${server.base}/hook/b`, {
      method: 'POST',
      headers: { 'x-github-event': 'issues' },
      body: '{"action":"opened"}',
    });
    expect((await server.events()).map((event) => event.label)).toEqual(['issues.opened', 'invoice.paid']);
  });

  it('searches the payload', async () => {
    server = await startApp();
    await send(`${server.base}/hook/a`, { method: 'POST', body: '{"customer":"Ada"}' });
    await send(`${server.base}/hook/b`, { method: 'POST', body: '{"customer":"Linus"}' });
    const { json } = await server.api<{ events: { path: string }[] }>('/api/events?q=ada');
    expect(json.events.map((event) => event.path)).toEqual(['/hook/a']);
  });

  it('streams new events over SSE', async () => {
    server = await startApp();
    const controller = new AbortController();
    const stream = await fetch(`${server.base}/api/stream`, { signal: controller.signal });
    const reader = stream.body!.getReader();
    await send(`${server.base}/hook/live`, { method: 'POST', body: '{}' });

    let text = '';
    while (!text.includes('event: captured')) {
      text += new TextDecoder().decode((await reader.read()).value);
    }
    expect(text).toContain('"path":"/hook/live"');
    controller.abort();
  });
});
