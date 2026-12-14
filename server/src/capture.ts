import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { CapturedEvent, Pair } from '../../shared/types.js';
import { INBOX_PATTERN } from './session.js';

/** Headers that would expose a visitor's identity or credentials on a public demo. */
const DEMO_REDACTED =
  /^(authorization|proxy-authorization|cookie|forwarded|x-forwarded-.*|x-real-ip|cf-connecting-ip|true-client-ip|fly-client-ip)$/i;

class BodyTooLargeError extends Error {}

export function isHookUrl(url: string): boolean {
  return /^\/hook(\/|\?|$)/.test(url);
}

/** `rawHeaders` preserves the original casing, order and duplicates. */
export function toPairs(rawHeaders: string[]): Pair[] {
  const result: Pair[] = [];
  for (let i = 0; i + 1 < rawHeaders.length; i += 2) result.push([rawHeaders[i]!, rawHeaders[i + 1]!]);
  return result;
}

function readBody(request: IncomingMessage, limit: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    request.on('data', (chunk: Buffer) => {
      size += chunk.length;
      // Past the limit the rest is drained and discarded so the sender still gets the 413.
      if (size <= limit) chunks.push(chunk);
    });
    request.on('end', () => (size > limit ? reject(new BodyTooLargeError()) : resolve(Buffer.concat(chunks))));
    request.on('error', reject);
  });
}

export interface CaptureOptions {
  maxBodyBytes: number;
  demo: boolean;
  /** Demo only: false once an address sent too much. */
  allow: (request: IncomingMessage) => boolean;
  onEvent: (event: CapturedEvent) => Promise<void>;
}

/** Records any request under /hook exactly as received, before any framework parsing. */
export async function handleHook(
  request: IncomingMessage,
  response: ServerResponse,
  options: CaptureOptions,
): Promise<void> {
  const reply = (status: number, payload: object) => {
    const body = JSON.stringify(payload);
    response.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'content-length': Buffer.byteLength(body),
    });
    response.end(request.method === 'HEAD' ? undefined : body);
  };

  let owner: string | undefined;
  if (options.demo) {
    const refuse = (status: number, error: string) => {
      request.resume();
      reply(status, { error });
    };
    if (!options.allow(request)) return refuse(429, 'Too many requests. Try again in a minute.');
    owner = INBOX_PATTERN.exec(request.url ?? '')?.[1];
    if (!owner) return refuse(404, 'On this demo, send to the personal address shown in your dashboard.');
  }

  let rawBody: Buffer;
  try {
    rawBody = await readBody(request, options.maxBodyBytes);
  } catch (error) {
    if (error instanceof BodyTooLargeError) {
      reply(413, { error: `Body exceeds the ${options.maxBodyBytes} byte limit.` });
    } else {
      response.destroy();
    }
    return;
  }

  const url = request.url ?? '/';
  const queryStart = url.indexOf('?');
  const headers = toPairs(request.rawHeaders);
  const event: CapturedEvent = {
    id: randomUUID(),
    ...(owner === undefined ? {} : { owner }),
    receivedAt: new Date().toISOString(),
    method: request.method ?? 'GET',
    path: queryStart === -1 ? url : url.slice(0, queryStart),
    query: queryStart === -1 ? [] : [...new URLSearchParams(url.slice(queryStart + 1))],
    headers: options.demo ? headers.filter(([name]) => !DEMO_REDACTED.test(name)) : headers,
    bodyBase64: rawBody.toString('base64'),
    size: rawBody.length,
    replays: [],
  };

  await options.onEvent(event);
  reply(200, { received: true, id: event.id });
}
