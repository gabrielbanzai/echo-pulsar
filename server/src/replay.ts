import http from 'node:http';
import https from 'node:https';
import type { Pair, ReplayResponse } from '../../shared/types.js';
import { toPairs } from './capture.js';

export const MAX_RESPONSE_BYTES = 1024 * 1024;

/** Headers tied to the original connection; they are recomputed for the new one. */
const CONNECTION_HEADERS = new Set([
  'accept-encoding',
  'connection',
  'content-length',
  'expect',
  'host',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'proxy-connection',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

export interface OutgoingRequest {
  url: string;
  method: string;
  headers: Pair[];
  body: Buffer;
}

export interface ReplayOutcome {
  response: ReplayResponse | null;
  error: string | null;
  latencyMs: number;
}

export function forwardableHeaders(headers: Pair[]): Pair[] {
  return headers.filter(([name]) => !CONNECTION_HEADERS.has(name.toLowerCase()));
}

export function parseTarget(url: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`Invalid destination URL: "${url}".`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// destinations are supported.');
  }
  return parsed;
}

/** Groups duplicated headers, keeping the casing of their first appearance. */
function toOutgoingHeaders(headers: Pair[]): Record<string, string | string[] | number> {
  const grouped = new Map<string, { name: string; values: string[] }>();
  for (const [name, value] of headers) {
    const entry = grouped.get(name.toLowerCase()) ?? { name, values: [] };
    entry.values.push(value);
    grouped.set(name.toLowerCase(), entry);
  }
  return Object.fromEntries(
    [...grouped.values()].map(({ name, values }) => [name, values.length === 1 ? values[0]! : values]),
  );
}

/** Sends the exact bytes to the destination. Redirects are reported, never followed. */
export function sendReplay(request: OutgoingRequest, timeoutMs: number): Promise<ReplayOutcome> {
  const started = performance.now();

  return new Promise((resolve) => {
    let settled = false;
    let timer: NodeJS.Timeout | undefined;
    const finish = (response: ReplayResponse | null, error: string | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ response, error, latencyMs: Math.round(performance.now() - started) });
    };

    try {
      const url = parseTarget(request.url);
      const transport = url.protocol === 'https:' ? https : http;
      const headers = toOutgoingHeaders(forwardableHeaders(request.headers));
      headers['accept-encoding'] = 'identity';
      if (request.body.length > 0 || !['GET', 'HEAD', 'DELETE', 'OPTIONS'].includes(request.method)) {
        headers['content-length'] = request.body.length;
      }

      const outgoing = transport.request(url, { method: request.method, headers }, (incoming) => {
        const chunks: Buffer[] = [];
        let size = 0;
        let truncated = false;
        const done = () =>
          finish(
            {
              status: incoming.statusCode ?? 0,
              headers: toPairs(incoming.rawHeaders),
              body: Buffer.concat(chunks).toString('utf8'),
              truncated,
            },
            null,
          );
        incoming.on('data', (chunk: Buffer) => {
          const room = MAX_RESPONSE_BYTES - size;
          chunks.push(chunk.subarray(0, room));
          size += Math.min(chunk.length, room);
          if (chunk.length > room) {
            truncated = true;
            done();
            incoming.destroy();
          }
        });
        incoming.on('end', done);
        incoming.on('error', (error) => finish(null, error.message));
      });

      timer = setTimeout(() => {
        finish(null, `No response within ${timeoutMs} ms.`);
        outgoing.destroy();
      }, timeoutMs);
      outgoing.on('error', (error: NodeJS.ErrnoException) =>
        finish(null, error.message || error.code || 'Request failed.'),
      );
      outgoing.end(request.body);
    } catch (error) {
      finish(null, (error as Error).message);
    }
  });
}
