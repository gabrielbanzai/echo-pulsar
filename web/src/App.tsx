import { useEffect, useState } from 'react';
import type { EventDetail, SettingsView } from '../../shared/types';
import { api } from './api';
import { ConfirmClear } from './components/ConfirmDialog';
import { EventView, type TabId } from './components/EventView';
import { Feed } from './components/Feed';
import { GuidePage } from './components/GuidePage';
import { ReceiverPage } from './components/ReceiverPage';
import { AddressBar, CopyButton, Icon } from './components/ui';
import { sampleCommand } from './presets';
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
  onGuide: () => void;
}

function EmptyState({ hasEvents, hookUrl, onGuide }: EmptyProps) {
  const { t } = useI18n();

  return (
    <div className="reveal mx-auto grid max-w-2xl grid-cols-[minmax(0,1fr)] gap-6 p-6 text-center md:py-12">
      <div className="radar text-signal mx-auto h-24 w-24">
        <img src="/favicon.svg" alt="" className="h-24 w-24" />
      </div>
      <div>
        <p className="text-3xl font-semibold">{hasEvents ? t.selectTitle : t.emptyTitle}</p>
        <p className="text-muted mt-2">{t.emptyText}</p>
      </div>
      <div className="card text-left">
        <p className="eyebrow mb-2">{t.yourAddress}</p>
        <AddressBar url={hookUrl} />
        <p className="text-muted mt-5 mb-2 text-sm">{t.trySending}</p>
        <div className="bg-inset border-line flex items-start gap-2 rounded-xl border p-3">
          <code className="text-ink min-w-0 flex-1 text-[13px] leading-6 break-all">{sampleCommand(hookUrl)}</code>
          <CopyButton value={sampleCommand(hookUrl)} />
        </div>
      </div>
      <button type="button" className="btn-primary justify-self-center" onClick={onGuide}>
        <Icon name="book" />
        {t.openGuide}
      </button>
    </div>
  );
}

type Page = '' | 'guide' | 'receive';

const pageFromHash = (): Page => (location.hash === '#guide' ? 'guide' : location.hash === '#receive' ? 'receive' : '');

/** Guide and configuration are pages of their own, so the browser's back button leaves them. */
function usePageRoute(): [Page, (page: Page) => void] {
  const [page, setPage] = useState(pageFromHash);
  useEffect(() => {
    const sync = () => setPage(pageFromHash());
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  return [
    page,
    (next) => {
      location.hash = next;
    },
  ];
}

function Dashboard({ onLang }: { onLang: (lang: Lang) => void }) {
  const { t, lang } = useI18n();
  const [settings, setSettings] = useState<SettingsView | null>(null);
  const [page, setPage] = usePageRoute();
  const showGuide = page === 'guide';
  const showReceiver = page === 'receive';
  const toggle = (next: Page) => setPage(page === next ? '' : next);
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
          <button type="button" className="btn" aria-pressed={showGuide} onClick={() => toggle('guide')}>
            <Icon name={showGuide ? 'close' : 'book'} />
            {showGuide ? t.backToEvents : t.guide}
          </button>
          <button type="button" className="btn-primary" aria-pressed={showReceiver} onClick={() => toggle('receive')}>
            <Icon name={showReceiver ? 'close' : 'sliders'} />
            {showReceiver ? t.backToEvents : t.configure}
          </button>
          <button type="button" className="btn-danger" disabled={feed.events.length === 0} onClick={() => setConfirmClear(true)}>
            <Icon name="trash" />
            {t.clearAll}
          </button>
        </div>
      </header>

      {(error ?? feed.error) && (
        <p role="alert" className="border-fail bg-surface text-fail border-b px-4 py-2 text-sm">
          {error ?? feed.error}
        </p>
      )}

      {showGuide && <GuidePage settings={settings} onBack={() => setPage('')} />}
      {showReceiver && <ReceiverPage settings={settings} onSaved={setSettings} onBack={() => setPage('')} />}
      <main hidden={page !== ''} className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] content-start lg:grid-cols-[25rem_minmax(0,1fr)] lg:content-stretch">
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
              onGuide={() => setPage('guide')}
            />
          )}
        </div>
      </main>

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
