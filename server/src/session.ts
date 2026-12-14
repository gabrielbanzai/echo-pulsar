import { createHash, randomBytes } from 'node:crypto';
import type { IncomingMessage } from 'node:http';

/**
 * Per-visitor isolation for public demo instances, without accounts.
 *
 * Each browser holds a random 256-bit token in an HttpOnly cookie: it is the only
 * thing that can read, replay or delete that visitor's events. The webhook address
 * carries an "inbox id", a one-way hash of the token: whoever learns the address
 * can send to the inbox but cannot read it. The server stores no session table.
 */

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
export const INBOX_PATTERN = /^\/hook\/s\/([a-f0-9]{32})(?=\/|\?|$)/;
const MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

export function newToken(): string {
  return randomBytes(32).toString('base64url');
}

export function inboxOf(token: string): string {
  return createHash('sha256').update(`echo-pulsar-inbox:${token}`).digest('hex').slice(0, 32);
}

export function isSecureRequest(request: IncomingMessage): boolean {
  if ('encrypted' in request.socket) return true;
  const forwarded = String(request.headers['x-forwarded-proto'] ?? '');
  return forwarded.split(',')[0]!.trim() === 'https';
}

/**
 * Over HTTPS the cookie uses the __Host- prefix, which other subdomains cannot
 * overwrite; an unprefixed cookie is then ignored.
 */
function cookieName(secure: boolean): string {
  return secure ? '__Host-ep_session' : 'ep_session';
}

export function readToken(request: IncomingMessage): string | null {
  const wanted = cookieName(isSecureRequest(request));
  for (const part of (request.headers.cookie ?? '').split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1 || part.slice(0, separator).trim() !== wanted) continue;
    const value = part.slice(separator + 1).trim();
    return TOKEN_PATTERN.test(value) ? value : null;
  }
  return null;
}

export function sessionCookie(request: IncomingMessage, token: string): string {
  const secure = isSecureRequest(request);
  const attributes = [
    `${cookieName(secure)}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${MAX_AGE_SECONDS}`,
  ];
  if (secure) attributes.push('Secure');
  return attributes.join('; ');
}
