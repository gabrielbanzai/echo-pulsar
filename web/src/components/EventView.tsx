import { useEffect, useState } from 'react';
import { prettyBody } from '../../../shared/diff';
import type { EventDetail, Pair, SettingsView, VerifyResult } from '../../../shared/types';
import { api } from '../api';
import { decodeBase64, formatSize, signatureLabel, signatureTone } from '../format';
import { HmacSeal } from './HmacSeal';
import { ReplayPanel } from './ReplayPanel';

function PairTable({ title, pairs }: { title: string; pairs: Pair[] }) {
  if (pairs.length === 0) return null;
  return (
    <div>
      <h3 className="label">{title}</h3>
      <dl className="code">
        {pairs.map(([name, value], index) => (
          <div key={index}>
            <dt className="text-echo-text inline">{name}: </dt>
            <dd className="inline">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Signature({ event }: { event: EventDetail }) {
  const [secret, setSecret] = useState('');
  const [result, setResult] = useState<VerifyResult>(event.signature);
  const [error, setError] = useState<string | null>(null);

  // A change to the global settings re-evaluates the event.
  useEffect(() => setResult(event.signature), [event.signature.status, event.signature.detail]); // eslint-disable-line react-hooks/exhaustive-deps

  async function verify() {
    try {
      setResult(await api.verify(event.id, { secret }));
      setError(null);
    } catch (failure) {
      setError((failure as Error).message);
    }
  }

  return (
    <section className="panel" aria-label="Signature verification">
      <div className="flex items-center gap-4">
        <HmacSeal status={result.status} />
        <div aria-live="polite">
          <p className={`text-base font-semibold ${signatureTone[result.status]}`}>{signatureLabel[result.status]}</p>
          <p className="text-muted text-xs">{result.detail}</p>
          <p className="text-muted font-mono text-xs">
            {result.provider} · {result.header}
          </p>
        </div>
      </div>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void verify();
        }}
      >
        <input
          className="field"
          type="password"
          autoComplete="off"
          aria-label="Secret to test for this event only"
          placeholder="Test another secret for this event"
          value={secret}
          onChange={(e) => setSecret(e.target.value)}
        />
        <button type="submit" className="button">
          Verify
        </button>
      </form>
      {error && (
        <p role="alert" className="text-fail mt-2 text-xs">
          {error}
        </p>
      )}
    </section>
  );
}

export function EventView({ event, settings }: { event: EventDetail; settings: SettingsView }) {
  return (
    <div className="grid content-start gap-4 p-4 xl:grid-cols-2">
      <div className="grid min-w-0 content-start gap-4">
        <header>
          <h2 className="font-mono text-lg break-all">
            <span className="text-signal font-bold">{event.method}</span> {event.path}
          </h2>
          <p className="text-muted font-mono text-xs">
            {new Date(event.receivedAt).toLocaleString()} · {formatSize(event.size)}
          </p>
        </header>
        <Signature event={event} />
        <section className="panel grid gap-3" aria-label="Request">
          <PairTable title="Query" pairs={event.query} />
          <PairTable title="Headers" pairs={event.headers} />
          <div>
            <h3 className="label">{event.bodyText === null ? 'Body (binary, base64)' : 'Body'}</h3>
            <pre className="code">
              {event.bodyText === null
                ? event.bodyBase64
                : prettyBody(decodeBase64(event.bodyBase64)) || '(empty)'}
            </pre>
          </div>
        </section>
      </div>
      <div className="min-w-0">
        <ReplayPanel event={event} settings={settings} />
      </div>
    </div>
  );
}
