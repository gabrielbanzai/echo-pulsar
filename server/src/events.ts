import type { CapturedEvent, EventDetail, EventSummary, VerifyResult } from '../../shared/types.js';
import { verifySignature } from './hmac.js';
import type { Settings } from './settings.js';

const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

function decodeText(body: Buffer): string | null {
  try {
    return decoder.decode(body);
  } catch {
    return null;
  }
}

/** Signature status is computed on read, so changing the secret re-evaluates the history. */
function signatureOf(event: CapturedEvent, settings: Settings): VerifyResult {
  return verifySignature(event.headers, Buffer.from(event.bodyBase64, 'base64'), {
    ...settings.verification(),
    receivedAt: new Date(event.receivedAt),
  });
}

export function toSummary(event: CapturedEvent, settings: Settings): EventSummary {
  const last = event.replays.at(-1);
  return {
    id: event.id,
    receivedAt: event.receivedAt,
    method: event.method,
    path: event.path,
    size: event.size,
    signature: signatureOf(event, settings).status,
    lastStatus: last ? (last.response?.status ?? 0) : null,
    replayCount: event.replays.length,
  };
}

export function toDetail(event: CapturedEvent, settings: Settings): EventDetail {
  return {
    ...event,
    bodyText: decodeText(Buffer.from(event.bodyBase64, 'base64')),
    signature: signatureOf(event, settings),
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
