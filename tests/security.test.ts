import { createHmac } from 'node:crypto';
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
    const url = `${server.base}/api/receiver`;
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
    expect((JSON.parse(reply.body) as SettingsView).receiver.signature.hasSecret).toBe(true);
  });

  it('only exposes the secret that is public anyway', async () => {
    server = await startApp({ demo: true });
    expect((await server.api<SettingsView>('/api/settings')).json.publicSecret).toBe('echo-pulsar-demo-secret');
    await server.close();
    server = await startApp({ demo: true, secret: 'private-one' });
    expect((await send(`${server.base}/api/settings`)).body).not.toContain('private-one');
  });

  it('has no demo target', async () => {
    server = await startApp();
    expect((await send(`${server.base}/demo-target`, { method: 'POST' })).status).toBe(404);
  });
});

describe('demo mode', () => {
  type Client = ReturnType<Awaited<ReturnType<typeof startApp>>['client']>;

  /** Opens the dashboard once, which issues the session, and returns the personal hook path. */
  async function visit(client: Client) {
    const { json: settings } = await client.api<SettingsView>('/api/settings');
    return settings.hookBase;
  }

  /** A signed webhook from outside, as a provider configured with the demo secret would send. */
  async function sample() {
    server = await startApp({ demo: true });
    const hook = await visit(server);
    const body = '{"type":"invoice.paid"}';
    const signature = createHmac('sha256', 'echo-pulsar-demo-secret').update(body).digest('hex');
    await send(`${server.base}${hook}/pay`, { method: 'POST', headers: { 'x-signature': signature }, body });
    return (await server.events())[0]!.id;
  }

  it('no longer offers a fake event', async () => {
    server = await startApp({ demo: true });
    await visit(server);
    expect((await server.api('/api/sample', 'POST')).status).toBe(404);
  });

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

  it('keeps 50 events per visitor', async () => {
    server = await startApp({ demo: true, maxEvents: 500, demoRateLimit: 1000 });
    const alice = server.client();
    const bob = server.client();
    const hookA = await visit(alice);
    const hookB = await visit(bob);
    await send(`${server.base}${hookB}/keep`, { method: 'POST' });
    for (let i = 0; i < 55; i++) await send(`${server.base}${hookA}/${i}`, { method: 'POST' });
    expect(await alice.events()).toHaveLength(50);
    expect(await bob.events()).toHaveLength(1);
  });

  it('never lets one visitor see or touch the events of another', async () => {
    server = await startApp({ demo: true });
    const alice = server.client();
    const eve = server.client();
    const hookA = await visit(alice);
    const hookE = await visit(eve);
    expect(hookA).not.toBe(hookE);
    await send(`${server.base}${hookA}/private`, { method: 'POST', body: '{"card":"alice-only"}' });
    const [summary] = await alice.events();
    const id = summary!.id;

    expect(await eve.events()).toEqual([]);
    expect((await eve.api<{ events: unknown[] }>('/api/events?q=alice')).json.events).toEqual([]);
    expect((await eve.api(`/api/events/${id}`)).status).toBe(404);
    expect((await eve.api(`/api/events/${id}`, 'DELETE')).status).toBe(404);
    expect((await eve.api(`/api/events/${id}/verify`, 'POST', {})).status).toBe(404);
    expect((await eve.api(`/api/events/${id}/replay`, 'POST', { url: '/demo-target' })).status).toBe(404);
    expect((await eve.api('/api/events', 'DELETE')).status).toBe(204);
    expect(await alice.events()).toHaveLength(1);
  });

  it('streams only to the owner', async () => {
    server = await startApp({ demo: true });
    const alice = server.client();
    const eve = server.client();
    const hookA = await visit(alice);
    const hookE = await visit(eve);
    const controller = new AbortController();
    const stream = await fetch(`${server.base}/api/stream`, {
      headers: { cookie: eve.cookie() },
      signal: controller.signal,
    });
    const reader = stream.body!.getReader();
    await send(`${server.base}${hookA}/alice-event`, { method: 'POST' });
    await send(`${server.base}${hookE}/eve-event`, { method: 'POST' });

    let text = '';
    while (!text.includes('eve-event')) text += new TextDecoder().decode((await reader.read()).value);
    expect(text).not.toContain('alice-event');
    controller.abort();
  });

  it('cannot be read with the webhook address alone', async () => {
    server = await startApp({ demo: true });
    const hook = await visit(server);
    const inbox = hook.split('/').at(-1)!;
    await send(`${server.base}${hook}/secret-event`, { method: 'POST' });
    expect((await send(`${server.base}/api/events`)).status).toBe(401);
    expect((await send(`${server.base}/api/stream`)).status).toBe(401);
    for (const value of [inbox, `${inbox}${'a'.repeat(11)}`]) {
      const reply = await send(`${server.base}/api/events`, { headers: { cookie: `ep_session=${value}` } });
      expect(reply.body).not.toContain('secret-event');
    }
    expect(server.cookie()).not.toContain(inbox);
  });

  it('hardens the session cookie', async () => {
    server = await startApp({ demo: true });
    const plain = (await send(`${server.base}/api/settings`)).headers['set-cookie']![0]!;
    expect(plain).toContain('HttpOnly');
    expect(plain).toContain('SameSite=Strict');

    const https = { 'x-forwarded-proto': 'https' };
    const secure = (await send(`${server.base}/api/settings`, { headers: https })).headers['set-cookie']![0]!;
    expect(secure).toMatch(/^__Host-ep_session=.*; Secure$/);

    // A cookie a sibling subdomain could plant (no __Host- prefix) is ignored over HTTPS.
    const planted = { ...https, cookie: `ep_session=${'a'.repeat(43)}` };
    expect((await send(`${server.base}/api/events`, { headers: planted })).status).toBe(401);
  });

  it('refuses other sites, shared addresses and floods', async () => {
    server = await startApp({ demo: true, demoRateLimit: 3 });
    const hook = await visit(server);
    for (const site of ['cross-site', 'same-site']) {
      const reply = await send(`${server.base}/api/events`, {
        headers: { cookie: server.cookie(), 'sec-fetch-site': site },
      });
      expect(reply.status).toBe(403);
    }
    expect((await send(`${server.base}/hook/anything`, { method: 'POST' })).status).toBe(404);
    const statuses = [];
    for (let i = 0; i < 4; i++) statuses.push((await send(`${server.base}${hook}/x`, { method: 'POST' })).status);
    expect(statuses).toContain(429);
  });

  it('redacts credentials and client addresses', async () => {
    server = await startApp({ demo: true });
    const hook = await visit(server);
    await send(`${server.base}${hook}/x`, {
      method: 'POST',
      headers: { authorization: 'Bearer abc', cookie: 'a=1', 'x-forwarded-for': '203.0.113.9' },
    });
    // From a browser, a saved password must not land in someone else's inbox.
    await send(`${server.base}${hook}/browser`, { headers: { authorization: 'Basic c2VjcmV0', 'sec-fetch-mode': 'navigate' } });
    const [fromBrowser] = await server.events();
    expect((await server.event(fromBrowser!.id)).headers.map(([name]) => name)).not.toContain('authorization');
    const summary = (await server.events()).find((event) => event.path.endsWith('/x'));
    const names = (await server.event(summary!.id)).headers.map(([name]) => name.toLowerCase());
    expect(names).toContain('authorization');
    expect(names).not.toContain('cookie');
    expect(names).not.toContain('x-forwarded-for');
  });
});
