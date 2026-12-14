import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { CapturedEvent, Pair } from '../../shared/types.js';
import { challengeReply } from './challenge.js';
import { rejectionOf, type Rules } from './rules.js';
import { INBOX_PATTERN } from './session.js';

/** Headers that would expose a visitor's identity or session on a public demo. */
const DEMO_REDACTED =
  /^(proxy-authorization|cookie|forwarded|x-forwarded-.*|x-real-ip|cf-connecting-ip|true-client-ip|fly-client-ip)$/i;
/** Answers are chosen by users: the browser must never treat one as a page of this origin. */
const ISOLATION = { 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" };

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

/** A browser visiting an address could leak its own saved password; webhook senders are not browsers. */
function redact(headers: Pair[]): Pair[] {
  const browser = headers.some(([name]) => name.toLowerCase() === 'sec-fetch-mode');
  return headers.filter(
    ([name]) => !DEMO_REDACTED.test(name) && !(browser && name.toLowerCase() === 'authorization'),
  );
}

export interface CaptureOptions {
  maxBodyBytes: number;
  demo: boolean;
  /** Demo only: false once an address sent too much. */
  allow: (request: IncomingMessage) => boolean;
  rulesFor: (owner: string | undefined) => Rules;
  onEvent: (event: CapturedEvent) => Promise<void>;
}

/** Records any request under /hook exactly as received, before any framework parsing. */
export async function handleHook(
  request: IncomingMessage,
  response: ServerResponse,
  options: CaptureOptions,
): Promise<void> {
  const send = (status: number, contentType: string, body: string) => {
    const empty = request.method === 'HEAD' || status === 204 || status === 304;
    response.writeHead(status, {
      ...ISOLATION,
      'content-type': `${contentType}; charset=utf-8`,
      ...(status === 204 || status === 304 ? {} : { 'content-length': Buffer.byteLength(body) }),
    });
    response.end(empty ? undefined : body);
  };
  const reply = (status: number, payload: object) => send(status, 'application/json', JSON.stringify(payload));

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
    headers: options.demo ? redact(headers) : headers,
    bodyBase64: rawBody.toString('base64'),
    size: rawBody.length,
    replays: [],
  };

  const rules = options.rulesFor(owner);
  const search = new URLSearchParams(queryStart === -1 ? '' : url.slice(queryStart + 1));
  // Rules are checked against what was sent, before any redaction.
  const refusal = rejectionOf(rules, { method: event.method, headers, query: search, body: rawBody });
  event.answer = { status: refusal?.status ?? rules.response.status, rejected: refusal?.rejected ?? null };
  await options.onEvent(event);

  // A turned-down request is still recorded, so the reason can be inspected.
  if (refusal) return reply(refusal.status, { received: false, id: event.id, error: refusal.error });

  const { status, contentType, body, delayMs } = rules.response;
  if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs).unref());
  if (response.destroyed) return;

  const challenge = challengeReply(event.method, search, rawBody);
  if (challenge) return send(200, challenge.contentType.split(';')[0]!, challenge.body);
  if (body) return send(status, contentType, body);
  reply(status, { received: true, id: event.id });
}
