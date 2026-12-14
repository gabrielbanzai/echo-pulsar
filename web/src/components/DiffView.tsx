import { diffLines, prettyBody, type DiffKind } from '../../../shared/diff';
import type { ReplayRecord } from '../../../shared/types';
import { statusTone } from '../format';

const lineStyle: Record<DiffKind, { mark: string; className: string }> = {
  same: { mark: ' ', className: 'text-muted' },
  added: { mark: '+', className: 'bg-ok/15 text-ink' },
  removed: { mark: '-', className: 'bg-fail/15 text-ink' },
};

function Outcome({ replay }: { replay: ReplayRecord }) {
  const status = replay.response?.status ?? 0;
  return (
    <span className="font-mono text-sm">
      <span className={`font-bold ${statusTone(status)}`}>{status || 'ERR'}</span>
      <span className="text-muted"> · {replay.latencyMs} ms</span>
    </span>
  );
}

function responseText(replay: ReplayRecord): string {
  return replay.response ? prettyBody(replay.response.body) : (replay.error ?? '');
}

export function DiffView({ previous, current }: { previous?: ReplayRecord; current: ReplayRecord }) {
  const lines = previous
    ? diffLines(responseText(previous), responseText(current))
    : responseText(current)
        .split('\n')
        .map((text) => ({ kind: 'same' as const, text }));
  const changed = lines.some((line) => line.kind !== 'same');
  const delta = previous ? current.latencyMs - previous.latencyMs : 0;

  return (
    <div className="reveal">
      <div className="mb-2 flex flex-wrap items-center gap-3">
        {previous && (
          <>
            <Outcome replay={previous} />
            <span aria-label="compared with" className="text-muted">
              →
            </span>
          </>
        )}
        <Outcome replay={current} />
        <span className="text-muted text-xs">
          {previous
            ? `${delta >= 0 ? '+' : ''}${delta} ms · body ${changed ? 'changed' : 'unchanged'}`
            : 'First replay: send again to compare responses.'}
        </span>
      </div>
      {current.error && (
        <p role="alert" className="text-fail mb-2 font-mono text-xs">
          {current.error}
        </p>
      )}
      <pre className="code" aria-label="Response body diff">
        {lines.map((line, index) => (
          <div key={index} className={lineStyle[line.kind].className}>
            <span className="select-none">{lineStyle[line.kind].mark} </span>
            {line.text}
          </div>
        ))}
      </pre>
      {current.response?.truncated && <p className="text-warn mt-1 text-xs">Response truncated at 1 MB.</p>}
    </div>
  );
}
