import { useState } from 'react';
import type { EventSummary, SignatureStatus } from '../../../shared/types';
import { formatSize, methodTone, shortPath, signatureTone, statusTone, timeAgo } from '../format';
import { useI18n } from '../i18n';
import { Icon } from './ui';

interface Props {
  events: EventSummary[];
  fresh: ReadonlySet<string>;
  selected: string | null;
  now: number;
  search: string;
  onSearch: (value: string) => void;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
}

type StatusFilter = 'all' | '2xx' | '3xx' | '4xx' | '5xx' | 'none';

function inStatusFilter(event: EventSummary, filter: StatusFilter): boolean {
  const status = event.lastStatus;
  if (filter === 'all') return true;
  if (filter === 'none') return status === null;
  if (status === null) return false;
  if (filter === '5xx') return status >= 500 || status === 0;
  return Math.floor(status / 100) === Number(filter[0]);
}

export function Feed({ events, fresh, selected, now, search, onSearch, onSelect, onDelete }: Props) {
  const { t, lang } = useI18n();
  const [method, setMethod] = useState('all');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [signature, setSignature] = useState<SignatureStatus | 'all'>('all');

  const methods = [...new Set(events.map((event) => event.method))].sort();
  const visible = events.filter(
    (event) =>
      (method === 'all' || event.method === method) &&
      (signature === 'all' || event.signature === signature) &&
      inStatusFilter(event, status),
  );

  return (
    <aside aria-label={t.events} className="bg-sidebar border-line flex min-h-0 flex-col border-b lg:border-r lg:border-b-0">
      <div className="border-line grid gap-3 border-b p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{t.events}</h2>
          <span className="chip">{visible.length}</span>
        </div>
        <label className="relative">
          <Icon name="search" className="text-muted absolute top-3 left-3 h-4 w-4" />
          <input
            type="search"
            className="field !pl-9"
            aria-label={t.searchPlaceholder}
            placeholder={t.searchPlaceholder}
            value={search}
            onChange={(e) => onSearch(e.target.value)}
          />
        </label>
        <div className="grid grid-cols-3 gap-2">
          <select className="field !px-2 !py-1.5 !text-xs" aria-label={t.filterMethod} value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="all">{t.allMethods}</option>
            {methods.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
          <select
            className="field !px-2 !py-1.5 !text-xs"
            aria-label={t.filterStatus}
            value={status}
            onChange={(e) => setStatus(e.target.value as StatusFilter)}
          >
            <option value="all">{t.allStatus}</option>
            <option value="2xx">2xx</option>
            <option value="3xx">3xx</option>
            <option value="4xx">4xx</option>
            <option value="5xx">{t.failed}</option>
            <option value="none">{t.notReplayed}</option>
          </select>
          <select
            className="field !px-2 !py-1.5 !text-xs"
            aria-label={t.filterSignature}
            value={signature}
            onChange={(e) => setSignature(e.target.value as SignatureStatus | 'all')}
          >
            <option value="all">{t.allSignatures}</option>
            {(['valid', 'invalid', 'missing', 'unconfigured'] as const).map((name) => (
              <option key={name} value={name}>
                {t.signature[name]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <ul className="max-h-[55vh] min-h-0 flex-1 space-y-2 overflow-y-auto p-3 lg:max-h-none">
        {visible.map((event) => {
          const active = event.id === selected;
          return (
            <li key={event.id} className={`group relative rounded-xl ${fresh.has(event.id) ? 'fresh' : ''}`}>
              <button
                type="button"
                aria-current={active}
                onClick={() => onSelect(event.id)}
                className={`w-full rounded-xl border p-3.5 text-left transition hover:-translate-y-px ${
                  active ? 'bg-raised border-signal' : 'bg-surface border-line hover:border-control'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span className={`bg-inset rounded-md px-2 py-0.5 font-mono text-xs font-bold ${methodTone(event.method)}`}>
                    {event.method}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-semibold">{event.label ?? shortPath(event.path)}</span>
                  {event.rejected && <span className="chip text-fail !border-fail !py-0">{t.refused}</span>}
                  {event.lastStatus !== null && (
                    <span className={`font-mono text-sm font-bold ${statusTone(event.lastStatus)}`}>
                      {event.lastStatus || 'ERR'}
                    </span>
                  )}
                </span>
                <span className="text-muted mt-2 block truncate font-mono text-xs">{shortPath(event.path)}</span>
                <span className="mt-2 flex items-center gap-2 text-xs">
                  <span className={`h-2 w-2 rounded-full bg-current ${signatureTone[event.signature]} ${fresh.has(event.id) ? 'ping' : ''}`} />
                  <span className={signatureTone[event.signature]}>{t.signature[event.signature]}</span>
                  <span className="text-muted ml-auto pr-9">
                    {timeAgo(event.receivedAt, now, lang)} · {formatSize(event.size)}
                  </span>
                </span>
              </button>
              <button
                type="button"
                aria-label={`${t.delete}: ${event.method} ${event.path}`}
                title={t.delete}
                onClick={() => onDelete(event.id)}
                className="text-muted hover:text-fail hover:bg-inset absolute right-2 bottom-2 rounded-lg p-1.5 transition lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100"
              >
                <Icon name="trash" />
              </button>
            </li>
          );
        })}
      </ul>
      {visible.length === 0 && (
        <p className="text-muted px-4 pb-6 text-center text-sm">{events.length ? t.noMatches : t.noEvents}</p>
      )}
    </aside>
  );
}
