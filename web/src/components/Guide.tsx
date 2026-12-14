import { useEffect, useRef } from 'react';
import type { SettingsView } from '../../../shared/types';
import { useI18n } from '../i18n';
import { AddressBar, Icon } from './ui';

const toneClass: Record<string, string> = {
  ok: 'bg-ok',
  warn: 'bg-warn',
  fail: 'bg-fail',
  signal: 'bg-signal',
};

function Steps({ items }: { items: string[] }) {
  return (
    <ol className="space-y-3">
      {items.map((text, index) => (
        <li key={index} className="flex gap-3">
          <span className="bg-inset text-signal flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold">
            {index + 1}
          </span>
          <span className="pt-0.5 text-sm leading-6">{text}</span>
        </li>
      ))}
    </ol>
  );
}

export function Guide({ settings, onClose }: { settings: SettingsView; onClose: () => void }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      onCancel={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="drawer bg-sidebar text-ink border-line m-0 ml-auto h-dvh max-h-none w-full max-w-xl border-l backdrop:bg-black/60"
    >
      <div className="grid gap-5 p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-2xl font-semibold">{t.guideTitle}</h2>
          <button type="button" className="btn" onClick={onClose}>
            <Icon name="close" />
            {t.close}
          </button>
        </div>
        <p className="leading-7">{t.guideWhat}</p>
        {settings.demo && <p className="border-warn text-warn rounded-xl border p-3 text-sm">{t.guideWarnDemo}</p>}

        <section className="card">
          <h3 className="mb-4 text-lg font-semibold">{t.guideQuick}</h3>
          <Steps items={t.guideQuickSteps} />
        </section>

        <section className="card grid gap-4">
          <h3 className="text-lg font-semibold">{t.guideReal}</h3>
          <Steps items={t.guideRealSteps} />
          <div>
            <p className="eyebrow mb-1">Payload URL</p>
            <AddressBar url={`${location.origin}${settings.hookBase}/github`} />
          </div>
          {settings.publicSecret ? (
            <div>
              <p className="eyebrow mb-1">{t.guideSecretDemo}</p>
              <AddressBar url={settings.publicSecret} />
            </div>
          ) : (
            !settings.demo && <p className="text-muted text-sm">{t.guideSecretLocal}</p>
          )}
          {isLocal && (
            <p className="text-muted text-sm">
              {t.guideLocalOnly} {location.port}
            </p>
          )}
        </section>

        <section className="card">
          <h3 className="mb-3 text-lg font-semibold">{t.guideColors}</h3>
          <ul className="space-y-2 text-sm">
            {t.guideColorList.map(([tone, text]) => (
              <li key={tone} className="flex items-center gap-3">
                <span className={`h-3 w-3 shrink-0 rounded-full ${toneClass[tone]}`} />
                {text}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </dialog>
  );
}
