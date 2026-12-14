import { useState } from 'react';
import { prettyBody } from '../../../shared/diff';
import type { EventDetail, Pair, ReplayRecord, SettingsView } from '../../../shared/types';
import { api } from '../api';
import { useI18n } from '../i18n';
import { DiffView } from './DiffView';
import { Icon } from './ui';

/** Keeps the beam on screen long enough to be seen when the target answers instantly. */
const MIN_BEAM_MS = 500;
const METHODS = ['DELETE', 'GET', 'HEAD', 'OPTIONS', 'PATCH', 'POST', 'PUT'];

const toText = (headers: Pair[]) => headers.map(([name, value]) => `${name}: ${value}`).join('\n');

export function ReplayPanel({ event, settings }: { event: EventDetail; settings: SettingsView }) {
  const { t } = useI18n();
  const originalHeaders = toText(event.headers);
  const originalBody = event.bodyText ?? '';
  const [url, setUrl] = useState(settings.defaultTarget);
  const [method, setMethod] = useState(event.method);
  const [headers, setHeaders] = useState(originalHeaders);
  const [body, setBody] = useState(originalBody);
  const [resign, setResign] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [replays, setReplays] = useState<ReplayRecord[]>(event.replays);

  function parseHeaders(text: string): Pair[] {
    return text
      .split('\n')
      .filter((line) => line.trim())
      .map((line) => {
        const colon = line.indexOf(':');
        if (colon < 1) throw new Error(t.invalidHeader(line));
        return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()];
      });
  }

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
          bodyText: body === originalBody ? undefined : body,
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
    setBody(originalBody);
    setError(null);
  }

  const current = replays.at(-1);

  return (
    <div className="grid items-start gap-4 2xl:grid-cols-2">
      <section className="card grid gap-4" aria-label={t.tabReplay}>
        <div className="grid gap-3 sm:grid-cols-[9rem_1fr]">
          <label>
            <span className="eyebrow mb-1 block">{t.method}</span>
            <select className="field" value={method} onChange={(e) => setMethod(e.target.value)}>
              {[...new Set([...METHODS, event.method])].map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          <label>
            <span className="eyebrow mb-1 block">{t.destination}</span>
            <input className="field font-mono" value={url} readOnly={settings.demo} onChange={(e) => setUrl(e.target.value)} />
          </label>
        </div>
        {settings.demo && <p className="text-muted -mt-2 text-xs">{t.lockedTarget}</p>}

        {event.bodyText === null ? (
          <p className="text-muted text-sm">{t.binaryBody}</p>
        ) : (
          <div>
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <span className="eyebrow">{t.body}</span>
              <span className="flex gap-2">
                <button type="button" className="btn !py-1 !text-xs" onClick={() => setBody(prettyBody(body))}>
                  {t.formatJson}
                </button>
                <button type="button" className="btn !py-1 !text-xs" onClick={reset}>
                  {t.reset}
                </button>
              </span>
            </div>
            <textarea
              className="field min-h-64 font-mono !text-[13px] leading-6"
              aria-label={t.body}
              spellCheck={false}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </div>
        )}

        <label className="bg-raised flex items-start gap-3 rounded-xl p-3">
          <input
            type="checkbox"
            className="accent-signal mt-1 h-4 w-4"
            checked={resign}
            disabled={!settings.receiver.signature.hasSecret}
            onChange={(e) => setResign(e.target.checked)}
          />
          <span>
            <span className="block text-sm font-semibold">{t.resign}</span>
            <span className="text-muted block text-xs">{t.resignHint}</span>
          </span>
        </label>

        <details>
          <summary className="text-muted hover:text-ink cursor-pointer text-sm">{t.editHeaders}</summary>
          <p className="text-muted my-2 text-xs">{t.headersHint}</p>
          <textarea
            className="field min-h-40 font-mono !text-[13px]"
            aria-label={t.headers}
            spellCheck={false}
            value={headers}
            onChange={(e) => setHeaders(e.target.value)}
          />
        </details>

        <div className="flex items-center gap-3">
          <span className="chip !py-1.5">EchoPulsar</span>
          <span className="beam" aria-hidden="true">
            {sending && <span className="beam-pulse" />}
          </span>
          <span className="chip max-w-56 truncate !py-1.5 font-mono" title={url}>
            {url}
          </span>
        </div>
        <button type="button" className="btn-echo" disabled={sending} onClick={() => void send()}>
          <Icon name="replay" className="h-5 w-5" />
          {sending ? t.sending : t.replay}
        </button>
        {error && (
          <p role="alert" className="text-fail text-sm">
            {error}
          </p>
        )}
      </section>

      <div aria-live="polite">
        {current && !sending && <DiffView key={current.id} previous={replays.at(-2)} current={current} />}
      </div>
    </div>
  );
}
