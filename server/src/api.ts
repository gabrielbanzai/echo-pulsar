import { randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type {
  Pair,
  ProviderSetting,
  ReceiverInput,
  ReplayInput,
  ReplayRecord,
  SettingsView,
} from '../../shared/types.js';
import type { Broadcaster } from './broadcaster.js';
import { DEMO_SECRET, type AppConfig } from './config.js';
import { matchesSearch, toDetail, toSummary } from './events.js';
import { signRequest, verifySignature } from './hmac.js';
import { clientAddress, type RateLimiter } from './rate-limit.js';
import { forwardableHeaders, parseTarget, sendReplay, type ReplayOutcome } from './replay.js';
import { inboxOf, newToken, readToken, sessionCookie } from './session.js';
import {
  AUTH_TYPES,
  CONTENT_TYPES,
  MAX_DELAY_MS,
  MAX_RESPONSE_BODY,
  METHODS,
  PROVIDER_SETTINGS,
  type RuleBook,
  type Rules,
} from './rules.js';
import type { EventStore } from './store.js';
import { VERSION } from './version.js';

export interface ApiContext {
  config: AppConfig;
  store: EventStore;
  rules: RuleBook;
  /** One-time tickets telling the demo target whose secret to check a replay with. */
  tickets: Map<string, Rules['signature']>;
  broadcaster: Broadcaster;
  limiter: RateLimiter;
}

const providerSchema = { type: 'string', enum: [...PROVIDER_SETTINGS] };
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
  const { config, store, rules, tickets, broadcaster } = context;

  /** The visitor's inbox on a demo; undefined on a local instance, where one user owns all. */
  const ownerOf = (request: FastifyRequest): string | undefined => {
    if (!config.demo) return undefined;
    const token = readToken(request.raw);
    return token ? inboxOf(token) : undefined;
  };
  const hookBase = (owner: string | undefined) => (owner ? `/hook/s/${owner}` : '/hook');

  if (config.demo) {
    app.addHook('onRequest', async (request, reply) => {
      const path = request.routeOptions.url ?? '';
      if (!path.startsWith('/api/')) return;
      if (request.method !== 'GET' && !context.limiter.allow(`api:${clientAddress(request.raw)}`)) {
        return reply.code(429).send({ error: 'Too many requests. Try again in a minute.' });
      }
      // /api/settings is where a session is issued; every other route requires one.
      if (path !== '/api/settings' && !readToken(request.raw)) {
        return reply.code(401).send({ error: 'Your demo session is missing. Reload the page.' });
      }
    });
  }

  const view = (owner: string | undefined): SettingsView => ({
    hookBase: hookBase(owner),
    receiver: rules.view(owner),
    defaultTarget: config.target,
    demo: config.demo,
    maxEvents: config.maxEvents,
    version: VERSION,
    publicSecret: config.demo && rules.get(owner).signature.secret === DEMO_SECRET ? DEMO_SECRET : null,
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

  app.get('/api/settings', async (request, reply) => {
    if (!config.demo) return view(undefined);
    const token = readToken(request.raw) ?? newToken();
    reply.header('set-cookie', sessionCookie(request.raw, token));
    return view(inboxOf(token));
  });

  const receiverSchema = {
    body: {
      type: 'object',
      required: ['methods', 'auth', 'signature', 'response'],
      additionalProperties: false,
      properties: {
        methods: { type: 'array', maxItems: METHODS.length, items: { type: 'string', enum: [...METHODS] } },
        auth: {
          type: 'object',
          required: ['type', 'name'],
          additionalProperties: false,
          properties: {
            type: { type: 'string', enum: [...AUTH_TYPES] },
            name: { type: 'string', maxLength: 100 },
            value: { type: 'string', maxLength: 500 },
          },
        },
        signature: {
          type: 'object',
          required: ['provider', 'header', 'required'],
          additionalProperties: false,
          properties: {
            provider: providerSchema,
            header: headerNameSchema,
            secret: { type: ['string', 'null'], maxLength: 500 },
            required: { type: 'boolean' },
          },
        },
        response: {
          type: 'object',
          required: ['status', 'contentType', 'body', 'delayMs'],
          additionalProperties: false,
          properties: {
            status: { type: 'integer', minimum: 200, maximum: 599 },
            contentType: { type: 'string', enum: [...CONTENT_TYPES] },
            body: { type: 'string', maxLength: MAX_RESPONSE_BODY },
            delayMs: { type: 'integer', minimum: 0, maximum: MAX_DELAY_MS },
          },
        },
      },
    },
  };

  app.put<{ Body: ReceiverInput }>('/api/receiver', { schema: receiverSchema }, async (request, reply) => {
    const owner = ownerOf(request);
    const problem = rules.set(owner, request.body);
    if (problem) return reply.code(400).send({ error: problem });
    broadcaster.send('reset', {}, owner);
    return view(owner);
  });

  app.delete('/api/receiver', async (request) => {
    const owner = ownerOf(request);
    rules.reset(owner);
    broadcaster.send('reset', {}, owner);
    return view(owner);
  });

  app.get<{ Querystring: { q?: string } }>('/api/events', async (request) => {
    const { q } = request.query;
    const events = store.list(ownerOf(request)).filter((event) => !q || matchesSearch(event, q));
    return { events: events.map((event) => toSummary(event, rules.get(event.owner))) };
  });

  app.delete<IdParams>('/api/events/:id', async (request, reply) => {
    const owner = ownerOf(request);
    if (!(await store.remove(request.params.id, owner))) return reply.code(404).send({ error: 'Event not found.' });
    broadcaster.send('reset', {}, owner);
    return reply.code(204).send();
  });

  app.delete('/api/events', async (request, reply) => {
    const owner = ownerOf(request);
    await store.clear(owner);
    broadcaster.send('reset', {}, owner);
    return reply.code(204).send();
  });

  app.get<IdParams>('/api/events/:id', async (request, reply) => {
    const event = store.get(request.params.id, ownerOf(request));
    if (!event) return reply.code(404).send({ error: 'Event not found.' });
    return toDetail(event, rules.get(event.owner));
  });

  app.post<IdParams & { Body: SignatureBody }>(
    '/api/events/:id/verify',
    { schema: signatureBodySchema },
    async (request, reply) => {
      const event = store.get(request.params.id, ownerOf(request));
      if (!event) return reply.code(404).send({ error: 'Event not found.' });
      return verifySignature(event.headers, Buffer.from(event.bodyBase64, 'base64'), {
        provider: request.body.provider ?? rules.get(event.owner).signature.provider,
        header: request.body.header ?? rules.get(event.owner).signature.header,
        secret: request.body.secret || rules.get(event.owner).signature.secret,
        receivedAt: new Date(event.receivedAt),
      });
    },
  );

  async function deliver(
    url: string,
    method: string,
    headers: Pair[],
    body: Buffer,
    signature: Rules['signature'],
  ): Promise<ReplayOutcome> {
    if (!config.demo) return sendReplay({ url, method, headers, body }, config.replayTimeoutMs);

    // Demo mode never touches the network: the request is injected into /demo-target.
    const started = performance.now();
    const ticket = randomUUID();
    tickets.set(ticket, signature);
    const response = await app
      .inject({
        method: method as 'POST',
        url: '/demo-target',
        headers: { ...Object.fromEntries(forwardableHeaders(headers)), 'x-echo-pulsar-ticket': ticket },
        payload: body,
      })
      .finally(() => tickets.delete(ticket));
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
      const event = store.get(request.params.id, ownerOf(request));
      if (!event) return reply.code(404).send({ error: 'Event not found.' });
      const input = request.body;
      const { signature } = rules.get(event.owner);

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
        if (!signature.secret) return reply.code(400).send({ error: 'Set a signing secret before re-signing.' });
        const signed = signRequest(headers, body, {
          provider: signature.provider,
          header: signature.header,
          secret: signature.secret,
        });
        const replaced = new Set(signed.map(([name]) => name.toLowerCase()));
        headers = [...headers.filter(([name]) => !replaced.has(name.toLowerCase())), ...signed];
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
        ...(await deliver(input.url, method, headers, body, signature)),
      };
      await store.addReplay(event.id, replay);
      broadcaster.send('updated', toSummary(event, rules.get(event.owner)), event.owner);
      return replay;
    },
  );

  app.get('/api/stream', (request, reply) => {
    const owner = ownerOf(request);
    if (!broadcaster.hasRoom(owner)) {
      return reply.code(503).send({ error: 'Too many live connections.' });
    }
    reply.hijack();
    broadcaster.add(reply.raw, owner);
  });
}
