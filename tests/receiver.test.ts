import { afterEach, describe, expect, it } from 'vitest';
import type { ReceiverInput, SettingsView } from '../shared/types.js';
import { rules, send, startApp } from './helpers.js';

let server: Awaited<ReturnType<typeof startApp>>;
afterEach(() => server.close());

const configure = (change: Partial<ReceiverInput>) =>
  server.api<SettingsView & { error?: string }>('/api/receiver', 'PUT', { ...rules(), ...change });
const hit = (path = '/hook/x', headers: Record<string, string> = {}, method = 'POST') =>
  send(`${server.base}${path}`, { method, headers, body: 'a=1' });
const basic = (text: string) => ({ authorization: `Basic ${Buffer.from(text).toString('base64')}` });

describe('receiving rules: authentication', () => {
  it.each([
    ['basic', 'ana', basic('ana:s3nha'), basic('ana:errada'), '/hook/x'],
    ['bearer', '', { authorization: 'Bearer s3nha' }, { authorization: 'Bearer errada' }, '/hook/x'],
    ['header', 'X-Api-Key', { 'x-api-key': 's3nha' }, { 'x-api-key': 'errada' }, '/hook/x'],
    ['query', 'token', {}, {}, '/hook/x?token=s3nha'],
  ] as const)('%s accepts the right credential and refuses the rest', async (type, name, good, bad, path) => {
    server = await startApp();
    expect((await configure({ auth: { type, name, value: 's3nha' } })).status).toBe(200);
    expect((await hit(path, good)).status).toBe(200);
    expect((await hit('/hook/x', bad)).status).toBe(401);
    expect((await hit()).status).toBe(401);
    // Refused requests are kept, with the reason.
    expect((await server.events()).map((event) => event.rejected)).toEqual(['auth', 'auth', null]);
  });

  it('keeps the stored password unless the kind changes, and never returns it', async () => {
    server = await startApp();
    await configure({ auth: { type: 'bearer', name: '', value: 'muito-secreto' } });
    const kept = await configure({ auth: { type: 'bearer', name: '' } });
    expect(kept.json.receiver.auth).toEqual({ type: 'bearer', name: '', hasValue: true });
    expect(JSON.stringify(kept.json)).not.toContain('muito-secreto');
    expect((await configure({ auth: { type: 'basic', name: 'ana' } })).status).toBe(400);
  });
});

describe('receiving rules: signature, method and response', () => {
  it('can require a valid signature', async () => {
    server = await startApp();
    const signature = { provider: 'auto', header: 'x-signature', required: true } as const;
    expect((await configure({ signature })).status).toBe(400);
    await configure({ signature: { ...signature, secret: 'k' } });
    expect((await hit()).status).toBe(401);
    expect((await server.events())[0]!.rejected).toBe('signature');
  });

  it('answers with the chosen status, body and delay, only for accepted methods', async () => {
    server = await startApp();
    await configure({
      methods: ['POST'],
      response: { status: 503, contentType: 'text/plain', body: 'volte depois', delayMs: 150 },
    });
    const started = Date.now();
    const reply = await hit();
    expect(Date.now() - started).toBeGreaterThanOrEqual(140);
    expect(reply).toMatchObject({ status: 503, body: 'volte depois' });
    expect((await hit('/hook/x', {}, 'PUT')).status).toBe(405);
  });

  it('never lets an answer run as a page', async () => {
    server = await startApp();
    const html = { status: 200, contentType: 'text/html', body: '<script>1</script>', delayMs: 0 };
    expect((await configure({ response: html as never })).status).toBe(400);
    const reply = await hit();
    expect(reply.headers['content-security-policy']).toBe("default-src 'none'; sandbox");
    expect(reply.headers['x-content-type-options']).toBe('nosniff');
  });
});

describe('receiving rules on a shared demo', () => {
  it('belong to one visitor only', async () => {
    server = await startApp({ demo: true });
    const alice = server.client();
    const bob = server.client();
    const hookA = (await alice.api<SettingsView>('/api/settings')).json.hookBase;
    const hookB = (await bob.api<SettingsView>('/api/settings')).json.hookBase;
    await alice.api('/api/receiver', 'PUT', { ...rules(), auth: { type: 'bearer', name: '', value: 'alice' } });

    expect((await hit(`${hookA}/x`)).status).toBe(401);
    expect((await hit(`${hookB}/x`)).status).toBe(200);
    expect((await bob.api<SettingsView>('/api/settings')).json.receiver.auth.type).toBe('none');
    expect((await send(`${server.base}/api/receiver`, { method: 'DELETE' })).status).toBe(401);
  });

  it('limits the delay', async () => {
    server = await startApp({ demo: true });
    await server.api('/api/settings');
    const response = { status: 200, contentType: 'application/json', body: '', delayMs: 30_000 } as const;
    expect((await configure({ response })).json.receiver.response.delayMs).toBe(10_000);
  });
});
