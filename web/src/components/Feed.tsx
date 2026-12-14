import { useState } from 'react';
import type { EventSummary, SignatureStatus } from '../../../shared/types';
import { formatSize, formatTime, signatureLabel, signatureTone, statusTone } from '../format';

interface Props {
  events: EventSummary[];
  fresh: ReadonlySet<string>;
  selected: string | null;
  search: string;
  onSearch: (value: string) => void;
  onSelect: (id: string) => void;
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

export function Feed({ events, fresh, selected, search, onSearch, onSelect }: Props) {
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
    <section aria-label="Captured webhooks" className="border-line flex min-h-0 flex-col border-b lg:border-r lg:border-b-0">
      <div className="border-line grid grid-cols-3 gap-2 border-b p-3">
        <input
          type="search"
          className="field col-span-3"
          aria-label="Search path, headers and payload"
          placeholder="Search path, headers, payload…"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
        />
        <select className="field" aria-label="Filter by HTTP method" value={method} onChange={(e) => setMethod(e.target.value)}>
          <option value="all">Method: all</option>
          {methods.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <select
          className="field"
          aria-label="Filter by last replay status"
          value={status}
          onChange={(e) => setStatus(e.target.value as StatusFilter)}
        >
          <option value="all">Status: all</option>
          <option value="2xx">2xx</option>
          <option value="3xx">3xx</option>
          <option value="4xx">4xx</option>
          <option value="5xx">5xx / failed</option>
          <option value="none">Not replayed</option>
        </select>
        <select
          className="field"
          aria-label="Filter by signature"
          value={signature}
          onChange={(e) => setSignature(e.target.value as SignatureStatus | 'all')}
        >
          <option value="all">HMAC: all</option>
          <option value="valid">Valid</option>
          <option value="invalid">Invalid</option>
          <option value="missing">Missing</option>
          <option value="unconfigured">Not checked</option>
        </select>
      </div>

      <ul className="max-h-[50vh] min-h-0 flex-1 overflow-y-auto lg:max-h-none">
        {visible.map((event) => (
          <li key={event.id} className="border-line border-b">
            <button
              type="button"
              aria-current={event.id === selected}
              onClick={() => onSelect(event.id)}
              className={`flex w-full items-center gap-3 px-4 py-3 text-left ${
                event.id === selected ? 'bg-surface' : 'hover:bg-surface'
              } ${fresh.has(event.id) ? 'fresh' : ''}`}
            >
              <span className={`h-2 w-2 shrink-0 rounded-full bg-current ${signatureTone[event.signature]} ${fresh.has(event.id) ? 'ping' : ''}`} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2">
                  <span className="text-signal text-xs font-bold">{event.method}</span>
                  <span className="truncate font-mono text-sm">{event.path}</span>
                </span>
                <span className="text-muted mt-1 flex gap-3 font-mono text-xs">
                  <time dateTime={event.receivedAt}>{formatTime(event.receivedAt)}</time>
                  <span>{formatSize(event.size)}</span>
                  <span className={signatureTone[event.signature]}>{signatureLabel[event.signature]}</span>
                </span>
              </span>
              {event.lastStatus !== null && (
                <span className={`font-mono text-xs font-bold ${statusTone(event.lastStatus)}`}>
                  {event.lastStatus || 'ERR'}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      {events.length > 0 && visible.length === 0 && (
        <p className="text-muted p-4 text-sm">No events match these filters.</p>
      )}
    </section>
  );
}
