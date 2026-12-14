import { afterEach, describe, expect, it } from 'vitest';
import type { ReplayRecord, SettingsView } from '../shared/types.js';
import { send, startApp } from './helpers.js';

let server: Awaited<ReturnType<typeof startApp>>;
afterEach(() => server.close());

const json = { 'content-type': 'application/json' };

describe('local mode', () => {
  it('hides the API from foreign Host names but still receives webhooks', async () => {
    server = await startApp();
    const headers = { host: 'attacker.example' };
    expect((await send(`${server.base}/api/events`, { headers })).status).toBe(403);
    expect((await send(`${server.base}/hook/x`, { method: 'POST', headers })).status).toBe(200);
  });

  it('allows a Host name that was explicitly added', async () => {
    server = await startApp({ allowedHosts: ['pulsar.internal'] });
    const reply = await send(`${server.base}/api/events`, { headers: { host: 'pulsar.internal:4040' } });
    expect(reply.status).toBe(200);
  });

  it('rejects cross-origin writes and non-JSON bodies', async () => {
    server = await startApp();
    const url = `${server.base}/api/settings`;
    const cross = await send(url, {
      method: 'PUT',
      headers: { ...json, origin: 'https://attacker.example' },
      body: '{"secret":"x"}',
    });
    const form = await send(url, { method: 'PUT', headers: { 'content-type': 'text/plain' }, body: '{}' });
    expect(cross.status).toBe(403);
    expect(form.status).toBe(415);
  });

  it('never returns the secret', async () => {
    server = await startApp({ secret: 'top-secret-value' });
    const reply = await send(`${server.base}/api/settings`);
    expect(reply.body).not.toContain('top-secret-value');
    expect((JSON.parse(reply.body) as SettingsView).hasSecret).toBe(true);
  });

  it('has no demo target', async () => {
    server = await startApp();
    expect((await send(`${server.base}/demo-target`, { method: 'POST' })).status).toBe(404);
  });
});

describe('demo mode', () => {
  async function sample() {
    server = await startApp({ demo: true });
    const created = await server.api<{ id: string }>('/api/sample', 'POST');
    return created.json.id;
  }

  it('only replays to the built-in target', async () => {
    const id = await sample();
    const blocked = await server.api(`/api/events/${id}/replay`, 'POST', { url: 'http://169.254.169.254/' });
    expect(blocked.status).toBe(400);
  });

  it('simulates a consumer, so edits change the response', async () => {
    const id = await sample();
    const replay = (input: object) =>
      server.api<ReplayRecord>(`/api/events/${id}/replay`, 'POST', { url: '/demo-target', ...input });

    expect((await replay({})).json.response?.status).toBe(200);
    expect((await replay({ bodyText: '{"a":1}' })).json.response?.status).toBe(401);
    expect((await replay({ bodyText: '{"a":1}', resign: true })).json.response?.status).toBe(200);
    expect((await replay({ bodyText: '{"simulate":{"status":503}}', resign: true })).json.response?.status).toBe(503);
  });

  it('caps the history at 50 and cannot be cleared or reconfigured', async () => {
    server = await startApp({ demo: true, maxEvents: 500 });
    for (let i = 0; i < 55; i++) await send(`${server.base}/hook/${i}`, { method: 'POST' });
    expect(await server.events()).toHaveLength(50);
    expect((await server.api('/api/events', 'DELETE')).status).toBe(403);
    expect((await server.api('/api/settings', 'PUT', { secret: 'x' })).status).toBe(403);
  });

  it('redacts credentials and client addresses', async () => {
    server = await startApp({ demo: true });
    await send(`${server.base}/hook/x`, {
      method: 'POST',
      headers: { authorization: 'Bearer abc', cookie: 'a=1', 'x-forwarded-for': '203.0.113.9' },
    });
    const [summary] = await server.events();
    const names = (await server.event(summary!.id)).headers.map(([name]) => name.toLowerCase());
    expect(names).not.toEqual(expect.arrayContaining(['authorization']));
    expect(names).not.toContain('cookie');
    expect(names).not.toContain('x-forwarded-for');
  });
});
