const MAX_CHALLENGE_LENGTH = 512;

export interface ChallengeReply {
  contentType: string;
  body: string;
}

const valid = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= MAX_CHALLENGE_LENGTH;

/**
 * Some providers only accept a webhook address after it echoes a value back. Without
 * this, the address could not even be registered with them:
 * Meta (Instagram, WhatsApp) sends a GET with hub.challenge; Slack a url_verification POST.
 */
export function challengeReply(method: string, query: URLSearchParams, body: Buffer): ChallengeReply | null {
  if (method === 'GET' && query.get('hub.mode') === 'subscribe') {
    const challenge = query.get('hub.challenge');
    return valid(challenge) ? { contentType: 'text/plain; charset=utf-8', body: challenge } : null;
  }
  if (method !== 'POST') return null;
  try {
    const parsed = JSON.parse(body.toString('utf8')) as { type?: unknown; challenge?: unknown } | null;
    if (parsed?.type !== 'url_verification' || !valid(parsed.challenge)) return null;
    return { contentType: 'application/json; charset=utf-8', body: JSON.stringify({ challenge: parsed.challenge }) };
  } catch {
    return null;
  }
}
