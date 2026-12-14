import { useEffect, useState, type KeyboardEvent } from 'react';
import { prettyBody } from '../../../shared/diff';
import type { EventDetail, Pair, ProviderSetting, SettingsView, VerifyResult } from '../../../shared/types';
import { api } from '../api';
import { formatDateTime, formatSize, methodTone, shortPath, signatureTone, statusTone, timeAgo } from '../format';
import { useI18n } from '../i18n';
import { PRESETS } from '../presets';
import { HmacSeal } from './HmacSeal';
import { JsonTree } from './JsonTree';
import { ReplayPanel } from './ReplayPanel';
import { CopyButton, Icon, Stat } from './ui';

function parseJson(text: string): { value: unknown } | null {
  try {
    return { value: JSON.parse(text) as unknown };
  } catch {
    return null;
  }
}

function Payload({ event }: { event: EventDetail }) {
  const { t } = useI18n();
  const json = event.bodyText === null ? null : parseJson(event.bodyText);
  const [mode, setMode] = useState<'tree' | 'raw'>('tree');
  /** Changing the key remounts the tree, which applies the new default depth. */
  const [openDepth, setOpenDepth] = useState(3);
  const showTree = json !== null && mode === 'tree';
  const text = event.bodyText ?? event.bodyBase64;

  if (event.size === 0) return <p className="card text-muted">{t.emptyBody}</p>;

  return (
    <section className="card" aria-label={t.tabData}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {json && (
          <div className="bg-inset flex rounded-lg p-1">
            {(['tree', 'raw'] as const).map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={mode === name}
                onClick={() => setMode(name)}
                className={`rounded-md px-3 py-1 text-sm ${mode === name ? 'bg-raised font-semibold' : 'text-muted'}`}
              >
                {name === 'tree' ? t.tree : t.raw}
              </button>
            ))}
          </div>
        )}
        {showTree && (
          <>
            <button type="button" className="btn !py-1 !text-xs" onClick={() => setOpenDepth(99)}>
              {t.expandAll}
            </button>
            <button type="button" className="btn !py-1 !text-xs" onClick={() => setOpenDepth(1)}>
              {t.collapseAll}
            </button>
          </>
        )}
        <span className="ml-auto">
          <CopyButton value={text} label={t.copy} />
        </span>
      </div>
      {event.bodyText === null && <p className="text-muted mb-2 text-sm">{t.binaryBody}</p>}
      <div className="well max-h-[60vh]">
        {showTree ? (
          <JsonTree key={openDepth} value={json.value} openDepth={openDepth} />
        ) : (
          <pre className="break-all whitespace-pre-wrap">{json ? prettyBody(text) : text}</pre>
        )}
      </div>
    </section>
  );
}

function PairList({ title, pairs }: { title: string; pairs: Pair[] }) {
  if (pairs.length === 0) return null;
  return (
    <div>
      <h3 className="eyebrow mb-2">{title}</h3>
      <dl className="bg-inset border-line divide-line divide-y rounded-xl border">
        {pairs.map(([name, value], index) => (
          <div key={index} className="group grid gap-1 px-4 py-2.5 sm:grid-cols-[minmax(9rem,16rem)_1fr_auto] sm:gap-4">
            <dt className="text-echo-text font-mono text-[13px] font-semibold break-all">{name}</dt>
            <dd className="font-mono text-[13px] break-all">{value}</dd>
            <CopyButton value={value} className="text-muted hover:text-ink justify-self-end rounded p-1" />
          </div>
        ))}
      </dl>
    </div>
  );
}

function Headers({ event }: { event: EventDetail }) {
  const { t } = useI18n();
  const [filter, setFilter] = useState('');
  const match = ([name, value]: Pair) => `${name} ${value}`.toLowerCase().includes(filter.toLowerCase());

  return (
    <section className="card grid gap-4" aria-label={t.tabHeaders}>
      <input
        type="search"
        className="field max-w-md"
        aria-label={t.filterHeaders}
        placeholder={t.filterHeaders}
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
      />
      <PairList title={t.query} pairs={event.query.filter(match)} />
      <PairList title={t.headers} pairs={event.headers.filter(match)} />
    </section>
  );
}

function Signature({ event, result }: { event: EventDetail; result: VerifyResult }) {
  const { t } = useI18n();
  const [secret, setSecret] = useState('');
  const [preset, setPreset] = useState<ProviderSetting>('auto');
  const [tested, setTested] = useState<VerifyResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const shown = tested ?? result;

  // A change to the global settings re-evaluates the event and discards the one-off test.
  useEffect(() => setTested(null), [result.status, result.detail]);

  async function verify() {
    try {
      setTested(await api.verify(event.id, { secret, provider: preset }));
      setError(null);
    } catch (failure) {
      setError((failure as Error).message);
    }
  }

  return (
    <section className="card grid gap-5" aria-label={t.tabSignature}>
      <div className="flex items-center gap-5" aria-live="polite">
        <HmacSeal status={shown.status} className="h-20 w-20" />
        <div>
          <p className={`text-2xl font-semibold ${signatureTone[shown.status]}`}>{t.signature[shown.status]}</p>
          <p className="mt-1">{t.signatureExplained[shown.status]}</p>
          <p className="text-muted mt-2 font-mono text-xs">{shown.detail}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 text-sm">
        <span className="chip">
          {t.algorithm}: {shown.provider}
        </span>
        <span className="chip">
          {t.headerName}: {shown.header}
        </span>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void verify();
        }}
      >
        <span className="eyebrow mb-1 block">{t.testSecret}</span>
        <div className="flex max-w-2xl flex-wrap gap-2">
          <select
            className="field !w-60"
            aria-label={t.preset}
            value={preset}
            onChange={(e) => setPreset(e.target.value as ProviderSetting)}
          >
            <option value="auto">{t.auto}</option>
            <option value="generic">{t.generic}</option>
            {PRESETS.map(([value, name]) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </select>
          <input
            className="field !w-auto min-w-48 flex-1"
            type="password"
            autoComplete="off"
            aria-label={t.testSecret}
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
          />
          <button type="submit" className="btn">
            {t.verify}
          </button>
        </div>
      </form>
      {error && (
        <p role="alert" className="text-fail text-sm">
          {error}
        </p>
      )}
    </section>
  );
}

const TABS = [
  { id: 'data', icon: 'data', label: 'tabData' },
  { id: 'headers', icon: 'list', label: 'tabHeaders' },
  { id: 'replay', icon: 'replay', label: 'tabReplay' },
  { id: 'signature', icon: 'shield', label: 'tabSignature' },
] as const;

export type TabId = (typeof TABS)[number]['id'];

interface Props {
  event: EventDetail;
  settings: SettingsView;
  now: number;
  tab: TabId;
  onTab: (tab: TabId) => void;
  onDelete: () => void;
}

export function EventView({ event, settings, now, tab, onTab, onDelete }: Props) {
  const { t, lang } = useI18n();
  const last = event.replays.at(-1);
  const lastStatus = last ? (last.response?.status ?? 0) : null;
  const { signature } = event;

  function onKey(e: KeyboardEvent) {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    const next = TABS[(TABS.findIndex((item) => item.id === tab) + step + TABS.length) % TABS.length]!;
    onTab(next.id);
    document.getElementById(`tab-${next.id}`)?.focus();
  }

  return (
    <div className="reveal mx-auto grid w-full max-w-[100rem] content-start gap-5 p-4 md:p-6">
      <header className="flex flex-wrap items-start gap-3">
        <span className={`bg-inset border-line rounded-lg border px-3 py-1.5 font-mono text-sm font-bold ${methodTone(event.method)}`}>
          {event.method}
        </span>
        <h2 className="min-w-0 flex-1 font-mono text-xl font-semibold break-all">{shortPath(event.path)}</h2>
        <button type="button" className="btn-danger" aria-label={t.delete} title={t.delete} onClick={onDelete}>
          <Icon name="trash" />
          <span className="hidden sm:inline">{t.delete}</span>
        </button>
      </header>

      {event.answer?.rejected && (
        <p role="status" className="border-fail bg-surface text-fail rounded-xl border p-4 leading-6">
          <strong>
            {t.refused} ({event.answer.status}).
          </strong>{' '}
          {t.refusedBecause[event.answer.rejected]}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label={t.tabSignature}>
          <span className={`flex items-center gap-2 ${signatureTone[signature.status]}`}>
            <HmacSeal status={signature.status} className="h-7 w-7" />
            {t.signature[signature.status]}
          </span>
        </Stat>
        <Stat label={t.lastReplay}>
          {lastStatus === null ? (
            <span className="text-muted">{t.never}</span>
          ) : (
            <span className={`font-mono ${statusTone(lastStatus)}`}>
              {lastStatus || t.networkError} · {last!.latencyMs} ms
            </span>
          )}
        </Stat>
        <Stat label={t.received}>
          <time dateTime={event.receivedAt} title={formatDateTime(event.receivedAt, lang)}>
            {timeAgo(event.receivedAt, now, lang)}
          </time>
        </Stat>
        <Stat label={t.size}>{formatSize(event.size)}</Stat>
      </div>

      <div role="tablist" className="border-line flex gap-1 overflow-x-auto border-b" onKeyDown={onKey}>
        {TABS.map((item) => (
          <button
            key={item.id}
            id={`tab-${item.id}`}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            aria-controls={`panel-${item.id}`}
            tabIndex={tab === item.id ? 0 : -1}
            onClick={() => onTab(item.id)}
            className={`flex items-center gap-2 rounded-t-xl border-b-2 px-4 py-3 text-sm font-semibold whitespace-nowrap transition ${
              tab === item.id ? 'border-signal bg-surface text-ink' : 'text-muted hover:text-ink border-transparent'
            }`}
          >
            <Icon name={item.icon} />
            {t[item.label]}
          </button>
        ))}
      </div>

      {/* Panels stay mounted so that edits survive switching tabs. */}
      <div id="panel-data" role="tabpanel" aria-labelledby="tab-data" hidden={tab !== 'data'}>
        <Payload event={event} />
      </div>
      <div id="panel-headers" role="tabpanel" aria-labelledby="tab-headers" hidden={tab !== 'headers'}>
        <Headers event={event} />
      </div>
      <div id="panel-replay" role="tabpanel" aria-labelledby="tab-replay" hidden={tab !== 'replay'}>
        <ReplayPanel event={event} settings={settings} />
      </div>
      <div id="panel-signature" role="tabpanel" aria-labelledby="tab-signature" hidden={tab !== 'signature'}>
        <Signature event={event} result={signature} />
      </div>
    </div>
  );
}
