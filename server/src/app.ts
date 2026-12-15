import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import http from 'node:http';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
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

/** Origin used for canonical and preview URLs: the configured one, else the one the visitor used. */
export function publicOrigin(request: FastifyRequest, configured: string | null): string {
  const forwarded = request.headers['x-forwarded-proto'];
  const proto = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim();
  const candidate = configured ?? `${proto === 'https' ? 'https' : 'http'}://${request.headers.host ?? 'localhost'}`;
  try {
    const url = new URL(candidate);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.origin : 'http://localhost';
  } catch {
    return 'http://localhost';
  }
}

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
    await app.register(fastifyStatic, { root: config.webDir, index: false });
    // Link previews need absolute URLs, so the page is rendered with this server's own origin.
    const template = readFileSync(join(config.webDir, 'index.html'), 'utf8');
    const page = (request: FastifyRequest, reply: FastifyReply) =>
      reply
        .type('text/html; charset=utf-8')
        .header('cache-control', 'public, max-age=300')
        .send(template.replaceAll('__ORIGIN__', publicOrigin(request, config.publicUrl)));
    app.get('/', page);
    app.get('/index.html', page);
    app.get('/robots.txt', (request, reply) =>
      reply
        .type('text/plain; charset=utf-8')
        .send(
          `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /hook/\nDisallow: /demo-target\n\nSitemap: ${publicOrigin(request, config.publicUrl)}/sitemap.xml\n`,
        ),
    );
    app.get('/sitemap.xml', (request, reply) =>
      reply
        .type('application/xml; charset=utf-8')
        .send(
          `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${publicOrigin(request, config.publicUrl)}/</loc></url>\n</urlset>\n`,
        ),
    );
  }

  return app;
}
