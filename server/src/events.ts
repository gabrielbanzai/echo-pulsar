import type { CapturedEvent, EventDetail, EventSummary, VerifyResult } from '../../shared/types.js';
import { findHeader, verifySignature } from './hmac.js';
import type { Rules } from './rules.js';

const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

function decodeText(body: Buffer): string | null {
  try {
    return decoder.decode(body);
  } catch {
    return null;
  }
}

/** Signature status is computed on read, so changing the secret re-evaluates the history. */
function signatureOf(event: CapturedEvent, rules: Rules): VerifyResult {
  return verifySignature(event.headers, Buffer.from(event.bodyBase64, 'base64'), {
    ...rules.signature,
    receivedAt: new Date(event.receivedAt),
  });
}

/** Names the event from the places providers usually put it. */
function labelOf(event: CapturedEvent): string | null {
  let body: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(Buffer.from(event.bodyBase64, 'base64').toString('utf8'));
    if (parsed && typeof parsed === 'object') body = parsed as Record<string, unknown>;
  } catch {
    // Not JSON: only the headers can name it.
  }
  const text = (value: unknown) => (typeof value === 'string' && value ? value.slice(0, 60) : null);
  const github = text(findHeader(event.headers, 'x-github-event'));
  if (github) {
    const action = text(body.action);
    return action ? `${github}.${action}` : github;
  }
  return text(body.type) ?? text(body.event) ?? text(body.object);
}

export function toSummary(event: CapturedEvent, rules: Rules): EventSummary {
  const last = event.replays.at(-1);
  return {
    id: event.id,
    receivedAt: event.receivedAt,
    method: event.method,
    path: event.path,
    size: event.size,
    signature: signatureOf(event, rules).status,
    rejected: event.answer?.rejected ?? null,
    lastStatus: last ? (last.response?.status ?? 0) : null,
    replayCount: event.replays.length,
    label: labelOf(event),
  };
}

export function toDetail(event: CapturedEvent, rules: Rules): EventDetail {
  return {
    ...event,
    bodyText: decodeText(Buffer.from(event.bodyBase64, 'base64')),
    signature: signatureOf(event, rules),
  };
}

/** Case-insensitive search over path, query, headers and payload. */
export function matchesSearch(event: CapturedEvent, search: string): boolean {
  const needle = search.toLowerCase();
  const haystack = [
    event.path,
    ...event.query.map((pair) => pair.join('=')),
    ...event.headers.map((pair) => pair.join(': ')),
    Buffer.from(event.bodyBase64, 'base64').toString('utf8'),
  ];
  return haystack.some((text) => text.toLowerCase().includes(needle));
}
