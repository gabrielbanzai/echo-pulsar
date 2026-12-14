import type { IncomingMessage } from 'node:http';

const PRIVATE_ADDRESS = /^(::1$|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|f[cd][0-9a-f]{2}:)/i;

/**
 * The visitor's address. X-Forwarded-For is only believed when the connection comes
 * from a private network (a reverse proxy), and only its last hop, which the proxy wrote.
 */
export function clientAddress(request: IncomingMessage): string {
  const socket = (request.socket.remoteAddress ?? '').replace(/^::ffff:/, '');
  if (!PRIVATE_ADDRESS.test(socket)) return socket;
  const forwarded = String(request.headers['x-forwarded-for'] ?? '')
    .split(',')
    .at(-1)!
    .trim();
  return forwarded || socket;
}

/** Fixed-window counter kept in memory. */
export class RateLimiter {
  private readonly hits = new Map<string, number>();
  private readonly timer: NodeJS.Timeout;

  constructor(
    private readonly limit: number,
    windowMs = 60_000,
  ) {
    this.timer = setInterval(() => this.hits.clear(), windowMs).unref();
  }

  allow(key: string): boolean {
    const count = (this.hits.get(key) ?? 0) + 1;
    this.hits.set(key, count);
    return count <= this.limit;
  }

  close(): void {
    clearInterval(this.timer);
  }
}
