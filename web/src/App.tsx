import { useEffect, useState } from 'react';
import type { EventDetail, SettingsView } from '../../shared/types';
import { api } from './api';
import { EventView } from './components/EventView';
import { Feed } from './components/Feed';
import { SettingsPanel } from './components/SettingsPanel';
import { useFeed } from './useFeed';

export function App() {
  const [settings, setSettings] = useState<SettingsView | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<EventDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const feed = useFeed(search);

  useEffect(() => {
    api.settings().then(setSettings, (failure: Error) => setError(failure.message));
  }, []);

  useEffect(() => {
    if (!selected) return;
    let stale = false;
    api.event(selected).then(
      (event) => !stale && setDetail(event),
      // The event was cleared or rotated out of the history.
      () => !stale && setDetail(null),
    );
    return () => {
      stale = true;
    };
  }, [selected, feed.revision]);

  const run = (task: () => Promise<unknown>) => {
    setError(null);
    task().catch((failure: Error) => setError(failure.message));
  };

  if (!settings) {
    return <p className="text-muted p-6">{error ?? 'Tuning the receiver…'}</p>;
  }

  const hookUrl = `${location.origin}/hook/test`;
  const shown = detail && detail.id === selected ? detail : null;

  return (
    <div className="flex min-h-screen flex-col lg:h-screen">
      <header className="border-line grid grid-cols-1 items-center gap-2 border-b px-4 py-2 md:grid-cols-[1fr_auto_1fr]">
        <p className="text-muted flex items-center gap-2 text-xs" role="status">
          <span className={`h-2 w-2 rounded-full ${feed.connected ? 'bg-signal' : 'bg-warn'}`} />
          {feed.connected ? 'Live' : 'Reconnecting…'}
          {settings.demo && (
            <span className="border-echo text-echo-text rounded border px-2 py-0.5 font-bold">
              PUBLIC DEMO · do not send real data
            </span>
          )}
        </p>
        <h1 className="flex items-center justify-center gap-2 text-lg font-semibold">
          <img src="/favicon.svg" alt="" className="h-8 w-8" />
          EchoPulsar
          <span className="text-muted font-mono text-xs font-normal">v{settings.version}</span>
        </h1>
        <div className="flex justify-end gap-2">
          <button type="button" className="button" onClick={() => run(api.sample)}>
            Send test event
          </button>
          {!settings.demo && (
            <>
              <button type="button" className="button" aria-expanded={showSettings} onClick={() => setShowSettings(!showSettings)}>
                Signature
              </button>
              <button type="button" className="button" disabled={feed.events.length === 0} onClick={() => run(api.clear)}>
                Clear
              </button>
            </>
          )}
        </div>
      </header>

      {showSettings && <SettingsPanel settings={settings} onSaved={setSettings} />}
      {(error ?? feed.error) && (
        <p role="alert" className="border-fail text-fail border-b px-4 py-2 text-sm">
          {error ?? feed.error}
        </p>
      )}

      <main className="grid min-h-0 flex-1 lg:grid-cols-[24rem_1fr]">
        <Feed
          events={feed.events}
          fresh={feed.fresh}
          selected={selected}
          search={search}
          onSearch={setSearch}
          onSelect={setSelected}
        />
        <div className="min-h-0 overflow-y-auto">
          {shown ? (
            <EventView key={shown.id} event={shown} settings={settings} />
          ) : (
            <div className="mx-auto max-w-xl p-8 text-center">
              <p className="mb-2 text-lg font-semibold">
                {feed.events.length ? 'Select an event to inspect it' : 'Listening for signals…'}
              </p>
              <p className="text-muted mb-4 text-sm">
                Point a webhook at any path under <code className="text-signal">/hook/</code>, or send a test event.
              </p>
              <pre className="code text-left">
                {`curl -X POST ${hookUrl} \\\n  -H "content-type: application/json" \\\n  -d '{"hello":"pulsar"}'`}
              </pre>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
