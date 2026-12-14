import { useState, type FormEvent } from 'react';
import type { ProviderSetting, SettingsView } from '../../../shared/types';
import { api, type SignatureInput } from '../api';
import { useI18n } from '../i18n';

interface Props {
  settings: SettingsView;
  onSaved: (settings: SettingsView) => void;
}

export function SettingsPanel({ settings, onSaved }: Props) {
  const { t } = useI18n();
  const [provider, setProvider] = useState<ProviderSetting>(settings.provider);
  const [header, setHeader] = useState(settings.header);
  const [secret, setSecret] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  async function save(input: SignatureInput) {
    try {
      onSaved(await api.saveSettings(input));
      setSecret('');
      setMessage(t.saved);
    } catch (failure) {
      setMessage((failure as Error).message);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void save({ provider, header, ...(secret ? { secret } : {}) });
  }

  return (
    <form
      onSubmit={submit}
      className="reveal bg-surface border-line grid gap-3 border-b p-4 md:grid-cols-[14rem_14rem_1fr_auto]"
    >
      <label>
        <span className="eyebrow mb-1 block">{t.preset}</span>
        <select className="field" value={provider} onChange={(e) => setProvider(e.target.value as ProviderSetting)}>
          <option value="auto">{t.auto}</option>
          <option value="generic">{t.generic}</option>
          <option value="github">GitHub</option>
          <option value="stripe">Stripe</option>
        </select>
      </label>
      <label>
        <span className="eyebrow mb-1 block">{t.genericHeader}</span>
        <input className="field" value={header} required onChange={(e) => setHeader(e.target.value)} />
      </label>
      <label>
        <span className="eyebrow mb-1 block">
          {t.secret} {settings.hasSecret && <span className="text-ok normal-case">· {t.secretSet}</span>}
        </span>
        <input
          className="field"
          type="password"
          autoComplete="off"
          value={secret}
          placeholder={settings.hasSecret ? t.secretKeep : 'whsec_…'}
          onChange={(e) => setSecret(e.target.value)}
        />
      </label>
      <div className="flex items-end gap-2">
        <button type="submit" className="btn-primary !py-2.5">
          {t.save}
        </button>
        {settings.hasSecret && (
          <button type="button" className="btn !py-2.5" onClick={() => void save({ secret: '' })}>
            {t.forget}
          </button>
        )}
      </div>
      {message && (
        <p role="status" className="text-muted text-sm md:col-span-4">
          {message}
        </p>
      )}
    </form>
  );
}
