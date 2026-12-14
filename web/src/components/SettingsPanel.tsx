import { useState, type FormEvent } from 'react';
import type { ProviderSetting, SettingsView } from '../../../shared/types';
import { api, type SignatureInput } from '../api';

interface Props {
  settings: SettingsView;
  onSaved: (settings: SettingsView) => void;
}

export function SettingsPanel({ settings, onSaved }: Props) {
  const [provider, setProvider] = useState<ProviderSetting>(settings.provider);
  const [header, setHeader] = useState(settings.header);
  const [secret, setSecret] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  async function save(input: SignatureInput) {
    try {
      onSaved(await api.saveSettings(input));
      setSecret('');
      setMessage('Saved. The secret is kept in memory only.');
    } catch (failure) {
      setMessage((failure as Error).message);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void save({ provider, header, ...(secret ? { secret } : {}) });
  }

  return (
    <form onSubmit={submit} className="border-line bg-surface grid gap-3 border-b p-4 md:grid-cols-[12rem_14rem_1fr_auto]">
      <label>
        <span className="label">Signature preset</span>
        <select className="field" value={provider} onChange={(e) => setProvider(e.target.value as ProviderSetting)}>
          <option value="auto">Auto-detect</option>
          <option value="generic">Generic HMAC-SHA256</option>
          <option value="github">GitHub</option>
          <option value="stripe">Stripe-style</option>
        </select>
      </label>
      <label>
        <span className="label">Generic header</span>
        <input className="field" value={header} required onChange={(e) => setHeader(e.target.value)} />
      </label>
      <label>
        <span className="label">Signing secret {settings.hasSecret && '(set)'}</span>
        <input
          className="field"
          type="password"
          autoComplete="off"
          value={secret}
          placeholder={settings.hasSecret ? 'Leave empty to keep the current one' : 'whsec_…'}
          onChange={(e) => setSecret(e.target.value)}
        />
      </label>
      <div className="flex items-end gap-2">
        <button type="submit" className="button">
          Save
        </button>
        {settings.hasSecret && (
          <button type="button" className="button" onClick={() => void save({ secret: '' })}>
            Forget secret
          </button>
        )}
      </div>
      {message && (
        <p role="status" className="text-muted text-xs md:col-span-4">
          {message}
        </p>
      )}
    </form>
  );
}
