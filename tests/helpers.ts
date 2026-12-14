import http from 'node:http';
import type { AddressInfo } from 'node:net';
import type { AppConfig } from '../server/src/config.js';
import { buildApp } from '../server/src/app.js';
import type { EventDetail, EventSummary, Pair, ProviderSetting } from '../shared/types.js';

export interface Reply {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: string;
}

/** Raw client: unlike fetch it can set Host and Origin and send a body with any method. */
export function send(
  url: string,
  options: { method?: string; headers?: http.OutgoingHttpHeaders; body?: Buffer | string } = {},
): Promise<Reply> {
  const body = Buffer.from(options.body ?? '');
  return new Promise((resolve, reject) => {
    const request = http.request(
      url,
      {
        method: options.method ?? 'GET',
        headers: { 'content-length': body.length, ...options.headers },
      },
      (response) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () =>
          resolve({
            status: response.statusCode ?? 0,
            headers: response.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          }),
        );
      },
    );
    request.on('error', reject);
    request.end(body);
  });
}

export async function startApp(overrides: Partial<AppConfig> = {}) {
  const app = await buildApp({ dataDir: null, ...overrides });
  await app.listen({ port: 0, host: '127.0.0.1' });
  const base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
  /** One simulated browser with its own cookie. */
  const client = () => {
    let cookie = '';
    const api = async <T>(path: string, method = 'GET', body?: unknown) => {
      const reply = await send(`${base}${path}`, {
        method,
        headers: {
          ...(cookie ? { cookie } : {}),
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      cookie = reply.headers['set-cookie']?.[0]?.split(';')[0] ?? cookie;
      return { status: reply.status, json: (reply.body ? JSON.parse(reply.body) : null) as T };
    };
    return {
      api,
      cookie: () => cookie,
      events: async () => (await api<{ events: EventSummary[] }>('/api/events')).json.events,
      event: async (id: string) => (await api<EventDetail>(`/api/events/${id}`)).json,
    };
  };
  return { app, base, client, ...client(), close: () => app.close() };
}

/** A full receiving configuration with only the signature fields a test cares about. */
export function rules(signature: { secret?: string | null; provider?: ProviderSetting; header?: string } = {}) {
  return {
    methods: [],
    auth: { type: 'none', name: '' },
    signature: { provider: 'auto', header: 'x-signature', required: false, ...signature },
    response: { status: 200, contentType: 'application/json', body: '', delayMs: 0 },
  };
}

export interface Received {
  method: string;
  url: string;
  headers: Pair[];
  body: Buffer;
}

/** A destination that records what it got and answers as instructed by the test. */
export async function startTarget(respond: (response: http.ServerResponse) => void) {
  const received: Received[] = [];
  const server = http.createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      const headers: Pair[] = [];
      for (let i = 0; i < request.rawHeaders.length; i += 2) {
        headers.push([request.rawHeaders[i]!, request.rawHeaders[i + 1]!]);
      }
      received.push({ method: request.method!, url: request.url!, headers, body: Buffer.concat(chunks) });
      respond(response);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/webhook`;
  const close = () =>
    new Promise<void>((resolve) => {
      server.closeAllConnections();
      server.close(() => resolve());
    });
  return { url, received, close };
}
