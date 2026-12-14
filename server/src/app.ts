import { existsSync } from 'node:fs';
import http from 'node:http';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyInstance } from 'fastify';
import type { CapturedEvent } from '../../shared/types.js';
import { registerApi } from './api.js';
import { Broadcaster } from './broadcaster.js';
import { handleHook, isHookUrl } from './capture.js';
import { resolveConfig, type AppConfig } from './config.js';
import { registerDemoTarget } from './demo.js';
import { toSummary } from './events.js';
import { clientAddress, RateLimiter } from './rate-limit.js';
import { registerSecurity } from './security.js';
import { RuleBook, type Rules } from './rules.js';
import { EventStore } from './store.js';

export async function buildApp(overrides: Partial<AppConfig> = {}): Promise<FastifyInstance> {
  const config = resolveConfig(overrides);
  const rules = new RuleBook(config);
  const tickets = new Map<string, Rules['signature']>();
  const broadcaster = new Broadcaster();
  const store = new EventStore({
    dir: config.dataDir,
    maxEvents: config.demo ? config.demoTotalEvents : config.maxEvents,
    maxPerOwner: config.demo ? config.maxEvents : undefined,
    maxBytes: config.maxStoreBytes,
  });
  const limiter = new RateLimiter(config.demoRateLimit);
  await store.init();

  const record = async (event: CapturedEvent) => {
    await store.add(event);
    broadcaster.send('captured', toSummary(event, rules.get(event.owner)), event.owner);
  };

  const app: FastifyInstance = Fastify({
    forceCloseConnections: true,
    // /hook is served straight from Node so no parser ever touches the raw bytes.
    serverFactory: (handler) =>
      http.createServer((request, response) => {
        if (!isHookUrl(request.url ?? '')) {
          handler(request, response);
          return;
        }
        handleHook(request, response, {
          maxBodyBytes: config.maxBodyBytes,
          demo: config.demo,
          allow: (incoming) => limiter.allow(`hook:${clientAddress(incoming)}`),
          rulesFor: (owner) => rules.get(owner),
          onEvent: record,
        }).catch((error: unknown) => {
          console.error('echo-pulsar: capture failed:', error);
          response.destroy();
        });
      }),
  });

  // Only JSON is accepted by the API, so "simple" cross-site form posts are rejected.
  app.removeContentTypeParser('text/plain');
  registerSecurity(app, config);
  app.addHook('preClose', async () => {
    broadcaster.close();
    limiter.close();
  });
  app.addHook('onClose', async () => store.flush());

  registerApi(app, { config, store, rules, tickets, broadcaster, limiter });
  if (config.demo) await registerDemoTarget(app, tickets, rules.defaults.signature);
  if (config.webDir && existsSync(config.webDir)) {
    await app.register(fastifyStatic, { root: config.webDir });
  }

  return app;
}
