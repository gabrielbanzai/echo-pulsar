import { useEffect, useState } from 'react';
import type { EventDetail, SettingsView } from '../../shared/types';
import { api } from './api';
import { ConfirmClear } from './components/ConfirmDialog';
import { EventView, type TabId } from './components/EventView';
import { Feed } from './components/Feed';
import { Guide } from './components/Guide';
import { SettingsPanel } from './components/SettingsPanel';
import { AddressBar, Icon } from './components/ui';
import { dictionaries, I18nContext, initialLang, rememberLang, type Lang, useI18n } from './i18n';
import { useFeed } from './useFeed';

export function App() {
  const [lang, setLang] = useState<Lang>(initialLang);
  useEffect(() => rememberLang(lang), [lang]);

  return (
    <I18nContext.Provider value={{ lang, t: dictionaries[lang] }}>
      <Dashboard onLang={setLang} />
    </I18nContext.Provider>
  );
}

/** Re-renders periodically so that "2 min ago" stays true. */
function useNow(interval: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), interval);
    return () => clearInterval(timer);
  }, [interval]);
  return now;
}

interface EmptyProps {
  hasEvents: boolean;
  hookUrl: string;
  onSample: () => void;
  onGuide: () => void;
}

function EmptyState({ hasEvents, hookUrl, onSample, onGuide }: EmptyProps) {
  const { t } = useI18n();
  const steps = [
    { title: t.step1, text: t.step1Text },
    { title: t.step2, text: t.step2Text },
    { title: t.step3, text: t.step3Text },
  ];

  return (
    <div className="reveal mx-auto grid max-w-3xl gap-8 p-6 text-center md:py-12">
      <div className="radar text-signal mx-auto h-24 w-24">
        <img src="/favicon.svg" alt="" className="h-24 w-24" />
      </div>
      <div>
        <p className="text-3xl font-semibold">{hasEvents ? t.selectTitle : t.emptyTitle}</p>
        <p className="text-muted mt-2">{t.emptyText}</p>
      </div>
      <ol className="grid gap-3 text-left sm:grid-cols-3">
        {steps.map((step, index) => (
          <li key={step.title} className="card">
            <span className="bg-inset text-signal flex h-9 w-9 items-center justify-center rounded-full font-bold">{index + 1}</span>
            <p className="mt-3 font-semibold">{step.title}</p>
            <p className="text-muted mt-1 text-sm">{step.text}</p>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap justify-center gap-3">
        <button type="button" className="btn-primary" onClick={onSample}>
          <Icon name="send" />
          {t.sendTest}
        </button>
        <button type="button" className="btn" onClick={onGuide}>
          <Icon name="book" />
          {t.guide}
        </button>
      </div>
      <div className="text-left">
        <p className="eyebrow mb-1">{t.yourAddress}</p>
        <AddressBar url={hookUrl} />
      </div>
    </div>
  );
}

function Dashboard({ onLang }: { onLang: (lang: Lang) => void }) {
  const { t, lang } = useI18n();
  const [settings, setSettings] = useState<SettingsView | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<EventDetail | null>(null);
  const [tab, setTab] = useState<TabId>('data');
  const [error, setError] = useState<string | null>(null);
  const feed = useFeed(search, settings !== null);
  const now = useNow(15_000);

  useEffect(() => {
    api.settings().then(setSettings, (failure: Error) => setError(failure.message));
  }, []);

  useEffect(() => {
    if (!selected) return;
    let stale = false;
    api.event(selected).then(
      (event) => !stale && setDetail(event),
      // The event was deleted or rotated out of the history.
      () => {
        if (stale) return;
        setDetail(null);
        setSelected(null);
      },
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
    return <p className="text-muted p-8">{error ?? t.loading}</p>;
  }

  const sample = () =>
    run(async () => {
      const { id } = await api.sample();
      setSelected(id);
    });
  const remove = (id: string) =>
    run(async () => {
      // Deselect first, so the view does not try to reload what is being deleted.
      if (id === selected) setSelected(null);
      await api.remove(id);
    });
  const shown = detail && detail.id === selected ? detail : null;

  return (
    <div className="flex min-h-screen flex-col lg:h-screen">
      <header className="bg-surface border-line flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-3">
        <h1 className="flex items-center gap-3 text-xl font-semibold">
          <img src="/favicon.svg" alt="" className="h-10 w-10" />
          EchoPulsar
          <span className="text-muted font-mono text-xs font-normal">v{settings.version}</span>
        </h1>
        <span className="chip" role="status">
          <span className={`h-2 w-2 rounded-full ${feed.connected ? 'bg-ok' : 'bg-warn'}`} />
          {feed.connected ? t.live : t.reconnecting}
        </span>
        {settings.demo && <span className="chip text-echo-text !border-echo-text">{t.demoBadge}</span>}

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div className="bg-inset flex rounded-lg p-1">
            {(['pt', 'en'] as const).map((code) => (
              <button
                key={code}
                type="button"
                aria-pressed={lang === code}
                onClick={() => onLang(code)}
                className={`rounded-md px-2.5 py-1 text-xs font-bold uppercase ${lang === code ? 'bg-raised' : 'text-muted'}`}
              >
                {code}
              </button>
            ))}
          </div>
          <button type="button" className="btn" onClick={() => setShowGuide(true)}>
            <Icon name="book" />
            {t.guide}
          </button>
          {!settings.demo && (
            <button type="button" className="btn" aria-expanded={showSettings} onClick={() => setShowSettings(!showSettings)}>
              <Icon name="sliders" />
              {t.settings}
            </button>
          )}
          <button type="button" className="btn-danger" disabled={feed.events.length === 0} onClick={() => setConfirmClear(true)}>
            <Icon name="trash" />
            {t.clearAll}
          </button>
          <button type="button" className="btn-primary" onClick={sample}>
            <Icon name="send" />
            {t.sendTest}
          </button>
        </div>
      </header>

      {showSettings && <SettingsPanel settings={settings} onSaved={setSettings} />}
      {(error ?? feed.error) && (
        <p role="alert" className="border-fail bg-surface text-fail border-b px-4 py-2 text-sm">
          {error ?? feed.error}
        </p>
      )}

      <main className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] content-start lg:grid-cols-[25rem_minmax(0,1fr)] lg:content-stretch">
        <Feed
          events={feed.events}
          fresh={feed.fresh}
          selected={selected}
          now={now}
          search={search}
          onSearch={setSearch}
          onSelect={setSelected}
          onDelete={remove}
        />
        <div className="min-h-0 overflow-y-auto">
          {shown ? (
            <EventView
              key={shown.id}
              event={shown}
              settings={settings}
              now={now}
              tab={tab}
              onTab={setTab}
              onDelete={() => remove(shown.id)}
            />
          ) : (
            <EmptyState
              hasEvents={feed.events.length > 0}
              hookUrl={`${location.origin}${settings.hookBase}/test`}
              onSample={sample}
              onGuide={() => setShowGuide(true)}
            />
          )}
        </div>
      </main>

      {showGuide && <Guide settings={settings} onClose={() => setShowGuide(false)} />}
      {confirmClear && (
        <ConfirmClear
          demo={settings.demo}
          onCancel={() => setConfirmClear(false)}
          onConfirm={() => {
            setConfirmClear(false);
            run(async () => {
              setSelected(null);
              await api.clear();
            });
          }}
        />
      )}
    </div>
  );
}
