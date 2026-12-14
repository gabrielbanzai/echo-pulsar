import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type {
  CapturedEvent,
  Pair,
  ProviderSetting,
  ReplayInput,
  ReplayRecord,
  SettingsView,
} from '../../shared/types.js';
import { type Broadcaster, MAX_SSE_CLIENTS } from './broadcaster.js';
import type { AppConfig } from './config.js';
import { matchesSearch, toDetail, toSummary } from './events.js';
import { detectProvider, headerFor, signBody, verifySignature } from './hmac.js';
import { forwardableHeaders, parseTarget, sendReplay, type ReplayOutcome } from './replay.js';
import type { Settings } from './settings.js';
import type { EventStore } from './store.js';
import { VERSION } from './version.js';

export interface ApiContext {
  config: AppConfig;
  store: EventStore;
  settings: Settings;
  broadcaster: Broadcaster;
  record: (event: CapturedEvent) => Promise<void>;
}

const providerSchema = { type: 'string', enum: ['auto', 'generic', 'github', 'stripe'] };
const headerNameSchema = { type: 'string', pattern: "^[!#$%&'*+.^_`|~0-9A-Za-z-]+$", maxLength: 100 };
const pairListSchema = {
  type: 'array',
  items: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 2 },
};

interface SignatureBody {
  provider?: ProviderSetting;
  header?: string;
  secret?: string | null;
}
type IdParams = { Params: { id: string } };

export function registerApi(app: FastifyInstance, context: ApiContext): void {
  const { config, store, settings, broadcaster } = context;

  const view = (): SettingsView => ({
    provider: settings.provider,
    header: settings.header,
    hasSecret: settings.secret !== null,
    defaultTarget: config.target,
    demo: config.demo,
    maxEvents: config.maxEvents,
    version: VERSION,
  });

  const signatureBodySchema = {
    body: {
      type: 'object',
      additionalProperties: false,
      properties: {
        provider: providerSchema,
        header: headerNameSchema,
        secret: { type: ['string', 'null'], maxLength: 500 },
      },
    },
  };

  app.get('/api/settings', async () => view());

  app.put<{ Body: SignatureBody }>('/api/settings', { schema: signatureBodySchema }, async (request, reply) => {
    if (config.demo) return reply.code(403).send({ error: 'Settings are read-only in demo mode.' });
    const { provider, header, secret } = request.body;
    if (provider) settings.provider = provider;
    if (header) settings.header = header.toLowerCase();
    if (secret !== undefined) settings.secret = secret || null;
    broadcaster.send('reset', {});
    return view();
  });

  app.get<{ Querystring: { q?: string } }>('/api/events', async (request) => {
    const { q } = request.query;
    const events = store.list().filter((event) => !q || matchesSearch(event, q));
    return { events: events.map((event) => toSummary(event, settings)) };
  });

  app.delete('/api/events', async (_request, reply) => {
    if (config.demo) return reply.code(403).send({ error: 'The shared demo history cannot be cleared.' });
    await store.clear();
    broadcaster.send('reset', {});
    return reply.code(204).send();
  });

  app.get<IdParams>('/api/events/:id', async (request, reply) => {
    const event = store.get(request.params.id);
    if (!event) return reply.code(404).send({ error: 'Event not found.' });
    return toDetail(event, settings);
  });

  app.post<IdParams & { Body: SignatureBody }>(
    '/api/events/:id/verify',
    { schema: signatureBodySchema },
    async (request, reply) => {
      const event = store.get(request.params.id);
      if (!event) return reply.code(404).send({ error: 'Event not found.' });
      return verifySignature(event.headers, Buffer.from(event.bodyBase64, 'base64'), {
        provider: request.body.provider ?? settings.provider,
        header: request.body.header ?? settings.header,
        secret: request.body.secret || settings.secret,
        receivedAt: new Date(event.receivedAt),
      });
    },
  );

  async function deliver(url: string, method: string, headers: Pair[], body: Buffer): Promise<ReplayOutcome> {
    if (!config.demo) return sendReplay({ url, method, headers, body }, config.replayTimeoutMs);

    // Demo mode never touches the network: the request is injected into /demo-target.
    const started = performance.now();
    const response = await app.inject({
      method: method as 'POST',
      url: '/demo-target',
      headers: Object.fromEntries(forwardableHeaders(headers)),
      payload: body,
    });
    return {
      response: {
        status: response.statusCode,
        headers: Object.entries(response.headers).map(([name, value]): Pair => [name, String(value)]),
        body: response.body,
        truncated: false,
      },
      error: null,
      latencyMs: Math.round(performance.now() - started),
    };
  }

  app.post<IdParams & { Body: ReplayInput }>(
    '/api/events/:id/replay',
    {
      bodyLimit: config.maxBodyBytes * 2 + 64 * 1024,
      schema: {
        body: {
          type: 'object',
          required: ['url'],
          additionalProperties: false,
          properties: {
            url: { type: 'string', maxLength: 2000 },
            method: { type: 'string', enum: ['DELETE', 'GET', 'HEAD', 'OPTIONS', 'PATCH', 'POST', 'PUT'] },
            headers: pairListSchema,
            bodyText: { type: 'string' },
            resign: { type: 'boolean' },
          },
        },
      },
    },
    async (request, reply) => {
      const event = store.get(request.params.id);
      if (!event) return reply.code(404).send({ error: 'Event not found.' });
      const input = request.body;

      if (config.demo) {
        if (input.url !== '/demo-target') {
          return reply.code(400).send({ error: 'Demo mode only replays to /demo-target.' });
        }
      } else {
        try {
          parseTarget(input.url);
        } catch (error) {
          return reply.code(400).send({ error: (error as Error).message });
        }
      }

      const original = Buffer.from(event.bodyBase64, 'base64');
      const body = input.bodyText === undefined ? original : Buffer.from(input.bodyText, 'utf8');
      const method = input.method ?? event.method;
      let headers = input.headers ?? event.headers;
      const edited =
        !body.equals(original) ||
        method !== event.method ||
        JSON.stringify(headers) !== JSON.stringify(event.headers);

      if (input.resign) {
        if (!settings.secret) return reply.code(400).send({ error: 'Set a signing secret before re-signing.' });
        const provider = detectProvider(headers, settings.provider);
        const name = headerFor(provider, settings.header);
        headers = [
          ...headers.filter(([header]) => header.toLowerCase() !== name),
          signBody(provider, settings.header, settings.secret, body),
        ];
      }

      const replay: ReplayRecord = {
        id: randomUUID(),
        at: new Date().toISOString(),
        url: input.url,
        method,
        headers: forwardableHeaders(headers),
        bodyBase64: body.toString('base64'),
        edited,
        resigned: input.resign === true,
        ...(await deliver(input.url, method, headers, body)),
      };
      await store.addReplay(event.id, replay);
      broadcaster.send('updated', toSummary(event, settings));
      return replay;
    },
  );

  app.post('/api/sample', async (_request, reply) => {
    const body = Buffer.from(
      JSON.stringify(
        {
          type: 'invoice.paid',
          id: `evt_${randomUUID().slice(0, 8)}`,
          data: { customer: 'cus_sample', amount: 4200, currency: 'usd' },
        },
        null,
        2,
      ),
    );
    const headers: Pair[] = [
      ['content-type', 'application/json'],
      ['user-agent', 'EchoPulsar-Sample/1.0'],
    ];
    if (settings.secret) {
      headers.push(signBody(detectProvider(headers, settings.provider), settings.header, settings.secret, body));
    }
    const event: CapturedEvent = {
      id: randomUUID(),
      receivedAt: new Date().toISOString(),
      method: 'POST',
      path: '/hook/sample',
      query: [],
      headers,
      bodyBase64: body.toString('base64'),
      size: body.length,
      replays: [],
    };
    await context.record(event);
    return reply.code(201).send({ id: event.id });
  });

  app.get('/api/stream', (_request, reply) => {
    if (broadcaster.size >= MAX_SSE_CLIENTS) {
      return reply.code(503).send({ error: 'Too many live connections.' });
    }
    reply.hijack();
    broadcaster.add(reply.raw);
  });
}
