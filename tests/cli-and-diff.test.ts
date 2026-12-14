import { describe, expect, it } from 'vitest';
import { parseCli } from '../cli/src/args.js';
import { diffLines, prettyBody } from '../shared/diff.js';

describe('CLI', () => {
  it('parses the documented command', () => {
    expect(parseCli(['--port', '4040', '--target', 'http://localhost:3000/webhook'])).toEqual({
      action: 'start',
      config: { port: 4040, target: 'http://localhost:3000/webhook' },
    });
  });

  it('reads the secret and port from the environment', () => {
    expect(parseCli([], { ECHO_PULSAR_SECRET: 's', PORT: '8080' })).toEqual({
      action: 'start',
      config: { port: 8080, secret: 's' },
    });
  });

  it.each([['--port', '0'], ['--port', 'abc'], ['--provider', 'acme'], ['--unknown']])('rejects %s %s', (...argv) => {
    expect(() => parseCli(argv)).toThrow();
  });
});

describe('diff', () => {
  it('marks added and removed lines', () => {
    const lines = diffLines(prettyBody('{"a":1,"b":2}'), prettyBody('{"a":1,"b":3}'));
    expect(lines.filter((line) => line.kind !== 'same')).toEqual([
      { kind: 'removed', text: '  "b": 2' },
      { kind: 'added', text: '  "b": 3' },
    ]);
  });
});
