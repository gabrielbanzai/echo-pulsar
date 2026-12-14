import { diffLines, prettyBody, type DiffKind } from '../../../shared/diff';
import type { ReplayRecord } from '../../../shared/types';
import { statusTone } from '../format';
import { useI18n } from '../i18n';

const lineStyle: Record<DiffKind, { mark: string; className: string }> = {
  same: { mark: ' ', className: 'text-muted' },
  added: { mark: '+', className: 'bg-ok/20 text-ink' },
  removed: { mark: '-', className: 'bg-fail/20 text-ink' },
};

function Outcome({ title, replay }: { title: string; replay: ReplayRecord }) {
  const { t } = useI18n();
  const status = replay.response?.status ?? 0;
  return (
    <div className="bg-raised min-w-36 flex-1 rounded-xl px-4 py-3">
      <p className="eyebrow">{title}</p>
      <p className={`font-mono text-3xl font-bold ${statusTone(status)}`}>{status || 'ERR'}</p>
      <p className="text-muted text-xs">{status ? `${replay.latencyMs} ms` : t.networkError}</p>
    </div>
  );
}

function responseText(replay: ReplayRecord): string {
  return replay.response ? prettyBody(replay.response.body) : (replay.error ?? '');
}

export function DiffView({ previous, current }: { previous?: ReplayRecord; current: ReplayRecord }) {
  const { t } = useI18n();
  const lines = previous
    ? diffLines(responseText(previous), responseText(current))
    : responseText(current)
        .split('\n')
        .map((text) => ({ kind: 'same' as const, text }));
  const changed = lines.some((line) => line.kind !== 'same');

  return (
    <section className="card reveal" aria-label={t.result}>
      <h3 className="mb-3 text-lg font-semibold">{t.result}</h3>
      <div className="mb-3 flex flex-wrap items-stretch gap-3">
        {previous && <Outcome title={t.previous} replay={previous} />}
        <Outcome title={t.current} replay={current} />
      </div>
      <p className="text-muted mb-3 text-sm">{previous ? (changed ? t.bodyChanged : t.bodySame) : t.firstReplay}</p>
      {current.error && (
        <p role="alert" className="text-fail mb-3 font-mono text-sm">
          {current.error}
        </p>
      )}
      <pre className="well max-h-96">
        {lines.map((line, index) => (
          <div key={index} className={`break-all whitespace-pre-wrap ${lineStyle[line.kind].className}`}>
            <span className="select-none">{lineStyle[line.kind].mark} </span>
            {line.text}
          </div>
        ))}
      </pre>
      {current.response?.truncated && <p className="text-warn mt-2 text-sm">{t.truncated}</p>}
    </section>
  );
}
