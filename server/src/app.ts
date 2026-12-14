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
import { registerSecurity } from './security.js';
import { Settings } from './settings.js';
import { EventStore } from './store.js';

export async function buildApp(overrides: Partial<AppConfig> = {}): Promise<FastifyInstance> {
  const config = resolveConfig(overrides);
  const settings = new Settings(config);
  const broadcaster = new Broadcaster();
  const store = new EventStore({ dir: config.dataDir, maxEvents: config.maxEvents, maxBytes: config.maxStoreBytes });
  await store.init();

  const record = async (event: CapturedEvent) => {
    await store.add(event);
    broadcaster.send('captured', toSummary(event, settings));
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
  app.addHook('preClose', async () => broadcaster.close());
  app.addHook('onClose', async () => store.flush());

  registerApi(app, { config, store, settings, broadcaster, record });
  if (config.demo) await registerDemoTarget(app, settings);
  if (config.webDir && existsSync(config.webDir)) {
    await app.register(fastifyStatic, { root: config.webDir });
  }

  return app;
}
