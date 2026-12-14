import { useState } from 'react';
import { prettyBody } from '../../../shared/diff';
import type { EventDetail, Pair, ReplayRecord, SettingsView } from '../../../shared/types';
import { api } from '../api';
import { DiffView } from './DiffView';

/** Keeps the beam on screen long enough to be seen when the target answers instantly. */
const MIN_BEAM_MS = 500;
const METHODS = ['DELETE', 'GET', 'HEAD', 'OPTIONS', 'PATCH', 'POST', 'PUT'];

const toText = (headers: Pair[]) => headers.map(([name, value]) => `${name}: ${value}`).join('\n');

function parseHeaders(text: string): Pair[] {
  return text
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => {
      const colon = line.indexOf(':');
      if (colon < 1) throw new Error(`Invalid header line: "${line}". Use "name: value".`);
      return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()];
    });
}

export function ReplayPanel({ event, settings }: { event: EventDetail; settings: SettingsView }) {
  const originalHeaders = toText(event.headers);
  const [url, setUrl] = useState(settings.defaultTarget);
  const [method, setMethod] = useState(event.method);
  const [headers, setHeaders] = useState(originalHeaders);
  const [body, setBody] = useState(event.bodyText ?? '');
  const [resign, setResign] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [replays, setReplays] = useState<ReplayRecord[]>(event.replays);

  async function send() {
    setSending(true);
    setError(null);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    try {
      // Untouched fields are omitted so that the server replays the original bytes and headers.
      const [replay] = await Promise.all([
        api.replay(event.id, {
          url,
          method,
          resign,
          headers: headers === originalHeaders ? undefined : parseHeaders(headers),
          bodyText: body === (event.bodyText ?? '') ? undefined : body,
        }),
        new Promise((done) => setTimeout(done, reduced ? 0 : MIN_BEAM_MS)),
      ]);
      setReplays((current) => [...current, replay]);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setSending(false);
    }
  }

  function reset() {
    setMethod(event.method);
    setHeaders(originalHeaders);
    setBody(event.bodyText ?? '');
    setError(null);
  }

  const current = replays.at(-1);

  return (
    <section className="panel" aria-label="Edit and replay">
      <h2 className="mb-3 text-base font-semibold">Edit &amp; replay</h2>
      <div className="mb-3 grid gap-2 sm:grid-cols-[7rem_1fr]">
        <select className="field" aria-label="HTTP method" value={method} onChange={(e) => setMethod(e.target.value)}>
          {[...new Set([...METHODS, event.method])].map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <input
          className="field"
          aria-label="Destination URL"
          value={url}
          readOnly={settings.demo}
          onChange={(e) => setUrl(e.target.value)}
        />
      </div>

      <label className="mb-3 block">
        <span className="label">Headers (one per line)</span>
        <textarea className="field" rows={5} spellCheck={false} value={headers} onChange={(e) => setHeaders(e.target.value)} />
      </label>

      <label className="mb-3 block">
        <span className="label">Body</span>
        {event.bodyText === null ? (
          <p className="text-muted text-xs">Binary body: it is replayed byte for byte and cannot be edited.</p>
        ) : (
          <textarea className="field" rows={10} spellCheck={false} value={body} onChange={(e) => setBody(e.target.value)} />
        )}
      </label>

      <div className="mb-3 flex flex-wrap items-center gap-3">
        {event.bodyText !== null && (
          <button type="button" className="button" onClick={() => setBody(prettyBody(body))}>
            Format JSON
          </button>
        )}
        <button type="button" className="button" onClick={reset}>
          Reset
        </button>
        <label className="text-muted flex items-center gap-2 text-xs">
          <input type="checkbox" checked={resign} disabled={!settings.hasSecret} onChange={(e) => setResign(e.target.checked)} />
          Re-sign with the configured secret
        </label>
      </div>

      <div className="mb-3 flex items-center gap-3">
        <button type="button" className="button-echo" disabled={sending} onClick={() => void send()}>
          {sending ? 'Sending…' : 'Replay'}
        </button>
        <span className="beam" aria-hidden="true">
          {sending && <span className="beam-pulse" />}
        </span>
        <span className="text-muted max-w-48 truncate font-mono text-xs" title={url}>
          {url}
        </span>
      </div>

      {error && (
        <p role="alert" className="text-fail mb-3 text-sm">
          {error}
        </p>
      )}
      <div aria-live="polite">
        {current && !sending && <DiffView key={current.id} previous={replays.at(-2)} current={current} />}
      </div>
    </section>
  );
}
