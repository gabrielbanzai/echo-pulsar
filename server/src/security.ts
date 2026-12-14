import type { FastifyInstance } from 'fastify';
import type { AppConfig } from './config.js';

const LOOPBACK_NAMES = ['localhost', '127.0.0.1', '[::1]'];
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function hostName(hostHeader: string): string {
  return hostHeader.toLowerCase().replace(/:\d+$/, '');
}

function isLoopbackAddress(address: string): boolean {
  return address === '::1' || address.startsWith('127.') || address.startsWith('::ffff:127.');
}

function originHost(origin: string): string | null {
  try {
    return new URL(origin).host.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Protects the dashboard and API (never /hook). Outside demo mode they only answer
 * to local Host names, which stops DNS rebinding and keeps them private when the
 * port is exposed through a tunnel. Writes must also come from the same origin.
 */
export function registerSecurity(app: FastifyInstance, config: AppConfig): void {
  const allowed = new Set([...LOOPBACK_NAMES, ...config.allowedHosts.map((host) => host.toLowerCase())]);

  app.addHook('onRequest', async (request, reply) => {
    reply.header('x-content-type-options', 'nosniff');
    reply.header('referrer-policy', 'no-referrer');
    if (request.url.startsWith('/api/')) reply.header('cache-control', 'no-store');
    reply.header(
      'content-security-policy',
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'",
    );

    const host = request.headers.host ?? '';
    if (!config.demo) {
      const remoteAllowed =
        config.allowedHosts.length > 0 || isLoopbackAddress(request.socket.remoteAddress ?? '');
      if (!allowed.has(hostName(host)) || !remoteAllowed) {
        return reply
          .code(403)
          .send({ error: 'The dashboard is local only. Use --allowed-host to open it under another name.' });
      }
    }

    // On a shared demo not even sibling subdomains may call the API.
    const site = request.headers['sec-fetch-site'];
    const foreign = site !== undefined && site !== 'same-origin' && site !== 'none';
    if (config.demo && request.url.startsWith('/api/') && foreign) {
      return reply.code(403).send({ error: 'Cross-site requests are not allowed.' });
    }

    // The demo target stands in for an external app, so it takes requests from anywhere.
    if (SAFE_METHODS.has(request.method) || request.url.startsWith('/demo-target')) return;
    const origin = request.headers.origin;
    const crossSite = request.headers['sec-fetch-site'] === 'cross-site';
    if (crossSite || (origin !== undefined && originHost(origin) !== host.toLowerCase())) {
      return reply.code(403).send({ error: 'Cross-origin requests are not allowed.' });
    }
  });
}
