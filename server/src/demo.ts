import type { FastifyInstance } from 'fastify';
import { toPairs } from './capture.js';
import { verifySignature } from './hmac.js';
import type { Rules } from './rules.js';

function parseJson(body: Buffer): { ok: true; value: unknown } | { ok: false } {
  if (body.length === 0) return { ok: true, value: null };
  try {
    return { ok: true, value: JSON.parse(body.toString('utf8')) };
  } catch {
    return { ok: false };
  }
}

/**
 * Stand-in for the developer's local app on public deployments. It answers like a
 * real webhook consumer so that editing a payload produces a visible diff:
 * 401 for a bad signature, 422 for broken JSON, or whatever `simulate.status` asks for.
 */
export async function registerDemoTarget(
  app: FastifyInstance,
  tickets: Map<string, Rules['signature']>,
  fallback: Rules['signature'],
): Promise<void> {
  await app.register(async (scope) => {
    scope.removeAllContentTypeParsers();
    scope.addContentTypeParser('*', { parseAs: 'buffer' }, (_request, body, done) => done(null, body));

    scope.route({
      method: ['DELETE', 'GET', 'HEAD', 'OPTIONS', 'PATCH', 'POST', 'PUT'],
      url: '/demo-target',
      handler: async (request, reply) => {
        const body = Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0);
        // Replays carry a one-time ticket naming whose secret to check with.
        const ticket = String(request.headers['x-echo-pulsar-ticket'] ?? '');
        const signature = verifySignature(toPairs(request.raw.rawHeaders), body, {
          ...(tickets.get(ticket) ?? fallback),
          receivedAt: new Date(),
        });
        if (signature.status === 'invalid') {
          return reply.code(401).send({ ok: false, error: 'invalid_signature', detail: signature.detail });
        }

        const parsed = parseJson(body);
        if (!parsed.ok) return reply.code(422).send({ ok: false, error: 'invalid_json' });

        const requested = (parsed.value as { simulate?: { status?: unknown } } | null)?.simulate?.status;
        const status =
          typeof requested === 'number' && Number.isInteger(requested) && requested >= 200 && requested <= 599
            ? requested
            : 200;
        return reply.code(status).send({
          ok: status < 400,
          signature: signature.status,
          method: request.method,
          bytes: body.length,
          echo: parsed.value,
        });
      },
    });
  });
}
