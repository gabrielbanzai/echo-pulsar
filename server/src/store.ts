import { appendFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { CapturedEvent, ReplayRecord } from '../../shared/types.js';

export const MAX_REPLAYS_PER_EVENT = 20;

export interface StoreOptions {
  dir: string | null;
  maxEvents: number;
  maxBytes: number;
  /** Limit per owner, applied on top of the global one. */
  maxPerOwner?: number;
}

type LogRecord =
  | { type: 'event'; event: CapturedEvent }
  | { type: 'replay'; eventId: string; replay: ReplayRecord };

function weight(event: CapturedEvent): number {
  return event.replays.reduce(
    (sum, replay) => sum + replay.bodyBase64.length + (replay.response?.body.length ?? 0),
    event.bodyBase64.length,
  );
}

/**
 * In-memory history, optionally mirrored to an append-only JSONL file that is
 * compacted once it holds noticeably more than what is still in memory.
 */
export class EventStore {
  private events: CapturedEvent[] = [];
  private queue: Promise<void> = Promise.resolve();
  private logged = 0;
  private logBytes = 0;
  private readonly file: string | null;

  constructor(private readonly options: StoreOptions) {
    this.file = options.dir ? path.join(options.dir, 'events.jsonl') : null;
  }

  async init(): Promise<void> {
    if (!this.file || !this.options.dir) return;
    await mkdir(this.options.dir, { recursive: true, mode: 0o700 });
    // Captured headers often carry tokens: keep the history out of the user's repository.
    await writeFile(path.join(this.options.dir, '.gitignore'), '*\n');

    let content = '';
    try {
      content = await readFile(this.file, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    for (const line of content.split('\n')) {
      if (!line) continue;
      try {
        this.apply(JSON.parse(line) as LogRecord);
      } catch {
        // A line cut short by a crash is dropped; the compaction below removes it.
      }
    }
    this.trim();
    await this.compact();
  }

  /** Newest first. */
  list(owner?: string): CapturedEvent[] {
    return this.events.filter((event) => event.owner === owner).reverse();
  }

  /** An event of another owner is reported exactly like one that does not exist. */
  get(id: string, owner?: string): CapturedEvent | undefined {
    return this.events.find((event) => event.id === id && event.owner === owner);
  }

  async add(event: CapturedEvent): Promise<void> {
    await this.commit({ type: 'event', event });
  }

  async addReplay(eventId: string, replay: ReplayRecord): Promise<void> {
    await this.commit({ type: 'replay', eventId, replay });
  }

  async remove(id: string, owner?: string): Promise<boolean> {
    const target = this.get(id, owner);
    if (!target) return false;
    this.events = this.events.filter((event) => event !== target);
    await this.enqueue(() => this.compact());
    return true;
  }

  async clear(owner?: string): Promise<void> {
    this.events = this.events.filter((event) => event.owner !== owner);
    await this.enqueue(() => this.compact());
  }

  /** Resolves once every pending write reached the disk. */
  flush(): Promise<void> {
    return this.queue;
  }

  private apply(record: LogRecord): void {
    if (record.type === 'event') {
      this.events.push(record.event);
      return;
    }
    const event = this.events.find((entry) => entry.id === record.eventId);
    if (!event) return;
    event.replays = [...event.replays, record.replay].slice(-MAX_REPLAYS_PER_EVENT);
  }

  private trim(): void {
    const { maxPerOwner } = this.options;
    if (maxPerOwner !== undefined) {
      const seen = new Map<string | undefined, number>();
      // Walks from the newest so that each owner keeps their latest events.
      for (let i = this.events.length - 1; i >= 0; i--) {
        const { owner } = this.events[i]!;
        const count = (seen.get(owner) ?? 0) + 1;
        seen.set(owner, count);
        if (count > maxPerOwner) this.events.splice(i, 1);
      }
    }
    let bytes = this.events.reduce((sum, event) => sum + weight(event), 0);
    while (
      this.events.length > this.options.maxEvents ||
      (bytes > this.options.maxBytes && this.events.length > 1)
    ) {
      bytes -= weight(this.events.shift()!);
    }
  }

  private async commit(record: LogRecord): Promise<void> {
    const line = `${JSON.stringify(record)}\n`;
    this.apply(record);
    this.trim();
    await this.enqueue(async () => {
      if (!this.file) return;
      await appendFile(this.file, line, { mode: 0o600 });
      this.logged += 1;
      this.logBytes += line.length;
      if (this.logged > this.options.maxEvents * 2 || this.logBytes > this.options.maxBytes * 2) {
        await this.compact();
      }
    });
  }

  private enqueue(task: () => Promise<void>): Promise<void> {
    // A failing disk must not stop captures: report it and keep serving from memory.
    this.queue = this.queue.then(task).catch((error: unknown) => {
      console.error('echo-pulsar: could not persist history:', (error as Error).message);
    });
    return this.queue;
  }

  private async compact(): Promise<void> {
    if (!this.file) return;
    const content = this.events.map((event) => `${JSON.stringify({ type: 'event', event })}\n`).join('');
    await writeFile(`${this.file}.tmp`, content, { mode: 0o600 });
    await rename(`${this.file}.tmp`, this.file);
    this.logged = this.events.length;
    this.logBytes = content.length;
  }
}
