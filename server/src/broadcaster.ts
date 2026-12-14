import type { ServerResponse } from 'node:http';

export const MAX_SSE_CLIENTS = 200;
export const MAX_SSE_CLIENTS_PER_OWNER = 8;
const HEARTBEAT_MS = 25_000;

/** Fan-out of server-sent events to every connected dashboard. */
export class Broadcaster {
  private readonly clients = new Map<ServerResponse, string | undefined>();
  private readonly heartbeat = setInterval(() => this.write(': ping\n\n'), HEARTBEAT_MS).unref();

  hasRoom(owner: string | undefined): boolean {
    if (this.clients.size >= MAX_SSE_CLIENTS) return false;
    if (owner === undefined) return true;
    return [...this.clients.values()].filter((value) => value === owner).length < MAX_SSE_CLIENTS_PER_OWNER;
  }

  add(response: ServerResponse, owner: string | undefined): void {
    response.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      'x-accel-buffering': 'no',
      'x-content-type-options': 'nosniff',
    });
    response.write('retry: 2000\n\n');
    this.clients.set(response, owner);
    response.on('close', () => this.clients.delete(response));
  }

  /** Only the owner's dashboards are told; null reaches everyone. */
  send(event: 'captured' | 'updated' | 'reset', data: unknown, owner: string | undefined | null): void {
    this.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`, owner);
  }

  close(): void {
    clearInterval(this.heartbeat);
    for (const client of this.clients.keys()) client.end();
    this.clients.clear();
  }

  private write(chunk: string, owner: string | undefined | null = null): void {
    for (const [client, clientOwner] of this.clients) {
      if (owner === null || clientOwner === owner) client.write(chunk);
    }
  }
}
