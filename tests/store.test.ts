import { appendFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EventStore } from '../server/src/store.js';
import type { CapturedEvent } from '../shared/types.js';

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'echo-pulsar-'));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

const event = (id: string): CapturedEvent => ({
  id,
  receivedAt: new Date().toISOString(),
  method: 'POST',
  path: '/hook/test',
  query: [],
  headers: [],
  bodyBase64: 'e30=',
  size: 2,
  replays: [],
});

async function open(maxEvents = 3) {
  const store = new EventStore({ dir, maxEvents, maxBytes: 1024 * 1024 });
  await store.init();
  return store;
}

describe('EventStore', () => {
  it('survives a restart and rotates the oldest events', async () => {
    const first = await open();
    for (const id of ['a', 'b', 'c', 'd', 'e']) await first.add(event(id));
    const second = await open();
    expect(second.list().map((entry) => entry.id)).toEqual(['e', 'd', 'c']);
  });

  it('compacts the file and keeps it out of Git', async () => {
    const store = await open(2);
    for (let i = 0; i < 20; i++) await store.add(event(String(i)));
    const lines = (await readFile(path.join(dir, 'events.jsonl'), 'utf8')).trim().split('\n');
    expect(lines.length).toBeLessThanOrEqual(4);
    expect(await readFile(path.join(dir, '.gitignore'), 'utf8')).toBe('*\n');
  });

  it('ignores a line cut short by a crash', async () => {
    const store = await open();
    await store.add(event('a'));
    await appendFile(path.join(dir, 'events.jsonl'), '{"type":"event","ev');
    expect((await open()).list()).toHaveLength(1);
  });

  it('clears the history on disk', async () => {
    const store = await open();
    await store.add(event('a'));
    await store.clear();
    expect((await open()).list()).toEqual([]);
  });
});
