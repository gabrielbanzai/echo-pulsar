import { useState, type FormEvent, type ReactNode } from 'react';
import type {
  AuthType,
  ProviderSetting,
  ReceiverInput,
  ResponseContentType,
  SettingsView,
} from '../../../shared/types';
import { api } from '../api';
import { useI18n, type Lang } from '../i18n';
import { PRESETS } from '../presets';
import { AddressBar, CopyButton, Icon } from './ui';

const METHODS = ['POST', 'GET', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
const CONTENT_TYPES: ResponseContentType[] = ['application/json', 'text/plain', 'application/xml', 'text/xml'];
const STATUSES = [200, 201, 202, 204, 400, 401, 403, 404, 409, 422, 429, 500, 502, 503];

const pt = {
  title: 'Configurar recebimento',
  lead: 'Defina como o seu endereço se comporta, como se fosse o sistema de verdade que vai receber os avisos.',
  address: 'Seu endereço de webhook',
  auth: 'Autenticação',
  authHelp: 'Quem envia precisa se identificar? Sem a credencial certa, o pedido é recusado com 401.',
  authTypes: {
    none: 'Nenhuma: qualquer um pode enviar',
    basic: 'Usuário e senha (Basic Auth)',
    bearer: 'Token no cabeçalho (Bearer)',
    header: 'Chave em um cabeçalho (API Key)',
    query: 'Chave no próprio endereço (?chave=…)',
  },
  user: 'Usuário',
  headerName: 'Nome do cabeçalho',
  paramName: 'Nome do parâmetro',
  password: 'Senha ou token',
  keep: 'deixe em branco para manter',
  signature: 'Assinatura',
  signatureHelp:
    'Muitos serviços assinam o aviso com uma senha secreta. Informe a mesma senha para o EchoPulsar conferir.',
  preset: 'Quem assina',
  auto: 'Detectar sozinho',
  generic: 'HMAC genérico (SHA-1, 256, 512)',
  signatureHeader: 'Cabeçalho da assinatura (genérico)',
  secret: 'Senha da assinatura',
  forget: 'Apagar a senha salva',
  require: 'Recusar quem não tiver assinatura válida (401)',
  response: 'Resposta que o remetente recebe',
  responseHelp: 'Simule o seu sistema: responda sucesso, erro ou demore de propósito para ver o que o remetente faz.',
  methods: 'Métodos aceitos (nenhum marcado = todos)',
  status: 'Código de resposta',
  delay: 'Atraso (segundos)',
  contentType: 'Formato',
  body: 'Conteúdo da resposta (em branco = confirmação padrão)',
  test: 'Teste com este comando',
  testHelp: 'Ele já leva a autenticação escolhida. Troque o que estiver entre < > e rode no terminal.',
  save: 'Salvar',
  saved: 'Salvo. Vale a partir do próximo pedido.',
  reset: 'Voltar ao padrão',
  unsaved: 'Há mudanças não salvas.',
  memory: 'Senhas ficam só na memória do servidor e somem quando ele reinicia.',
  demo: 'Demo pública: invente senhas só para o teste, nunca use uma senha real.',
};

const en: typeof pt = {
  title: 'Configure receiving',
  lead: 'Decide how your address behaves, as if it were the real system that will receive the notices.',
  address: 'Your webhook address',
  auth: 'Authentication',
  authHelp: 'Must the sender identify itself? Without the right credential the request is refused with 401.',
  authTypes: {
    none: 'None: anyone can send',
    basic: 'User and password (Basic Auth)',
    bearer: 'Token in a header (Bearer)',
    header: 'Key in a header (API Key)',
    query: 'Key in the address (?key=…)',
  },
  user: 'User',
  headerName: 'Header name',
  paramName: 'Parameter name',
  password: 'Password or token',
  keep: 'leave empty to keep',
  signature: 'Signature',
  signatureHelp: 'Many services sign the notice with a secret. Enter the same secret so EchoPulsar can check it.',
  preset: 'Who signs',
  auto: 'Detect automatically',
  generic: 'Generic HMAC (SHA-1, 256, 512)',
  signatureHeader: 'Signature header (generic)',
  secret: 'Signature secret',
  forget: 'Forget the stored secret',
  require: 'Refuse requests without a valid signature (401)',
  response: 'What the sender gets back',
  responseHelp: 'Simulate your system: answer success, fail, or be slow on purpose to see what the sender does.',
  methods: 'Accepted methods (none ticked = all)',
  status: 'Status code',
  delay: 'Delay (seconds)',
  contentType: 'Format',
  body: 'Response body (empty = standard acknowledgement)',
  test: 'Test it with this command',
  testHelp: 'It already carries the authentication you chose. Replace what is between < > and run it in a terminal.',
  save: 'Save',
  saved: 'Saved. Applies from the next request.',
  reset: 'Back to defaults',
  unsaved: 'You have unsaved changes.',
  memory: 'Passwords live only in the server memory and are gone when it restarts.',
  demo: 'Public demo: make up passwords for testing, never use a real one.',
};

const words: Record<Lang, typeof pt> = { pt, en };

/** The command that would be accepted by the rules on screen. */
function testCommand(url: string, form: ReceiverInput): string {
  const program = navigator.userAgent.includes('Windows') ? 'curl.exe' : 'curl';
  const { type, name } = form.auth;
  const value = form.auth.value || '<senha>';
  const method = form.methods.includes('POST') || form.methods.length === 0 ? 'POST' : form.methods[0]!;
  const address = type === 'query' ? `${url}?${name || '<nome>'}=${value}` : url;
  const credentials = {
    none: '',
    query: '',
    basic: ` -u "${name || '<usuario>'}:${value}"`,
    bearer: ` -H "Authorization: Bearer ${value}"`,
    header: ` -H "${name || '<nome>'}: ${value}"`,
  }[type];
  const data = method === 'GET' || method === 'HEAD' ? '' : ' -d "pedido=123"';
  return `${program} -i -X ${method} "${address}"${credentials}${data}`;
}

function Block({ title, help, children }: { title: string; help: string; children: ReactNode }) {
  return (
    <section className="card grid grid-cols-[minmax(0,1fr)] gap-4">
      <div>
        <h2 className="text-xl font-semibold">{title}</h2>
        <p className="text-muted mt-1 text-sm leading-6">{help}</p>
      </div>
      {children}
    </section>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="eyebrow mb-1 block">{label}</span>
      {children}
    </label>
  );
}

function fromSettings({ receiver }: SettingsView): ReceiverInput {
  return {
    methods: receiver.methods,
    auth: { type: receiver.auth.type, name: receiver.auth.name, value: '' },
    signature: {
      provider: receiver.signature.provider,
      header: receiver.signature.header,
      required: receiver.signature.required,
    },
    response: receiver.response,
  };
}

interface Props {
  settings: SettingsView;
  onSaved: (settings: SettingsView) => void;
  onBack: () => void;
}

export function ReceiverPage({ settings, onSaved, onBack }: Props) {
  const { lang, t } = useI18n();
  const w = words[lang];
  const [form, setForm] = useState(() => fromSettings(settings));
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null);
  const [dirty, setDirty] = useState(false);
  const { receiver } = settings;
  const { auth, signature, response } = form;

  function change(next: Partial<ReceiverInput>) {
    setForm({ ...form, ...next });
    setDirty(true);
    setMessage(null);
  }

  async function apply(task: () => Promise<SettingsView>) {
    try {
      const saved = await task();
      onSaved(saved);
      setForm(fromSettings(saved));
      setDirty(false);
      setMessage({ text: w.saved, failed: false });
    } catch (failure) {
      setMessage({ text: (failure as Error).message, failed: true });
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void apply(() => api.saveReceiver(form));
  }

  return (
    <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
      <form
        onSubmit={submit}
        className="reveal mx-auto grid max-w-4xl grid-cols-[minmax(0,1fr)] gap-5 p-4 md:p-8"
      >
        <header>
          <h1 className="text-3xl font-semibold">{w.title}</h1>
          <p className="text-muted mt-2">{w.lead}</p>
          {settings.demo && (
            <p className="border-warn text-warn mt-3 rounded-xl border p-3 text-sm">{w.demo}</p>
          )}
        </header>

        <div>
          <p className="eyebrow mb-1">{w.address}</p>
          <AddressBar url={`${location.origin}${settings.hookBase}/test`} />
        </div>

        <Block title={w.auth} help={w.authHelp}>
          <select
            className="field"
            aria-label={w.auth}
            value={auth.type}
            onChange={(e) => {
              const type = e.target.value as AuthType;
              const name = type === 'header' ? 'x-api-key' : type === 'query' ? 'token' : '';
              change({ auth: { type, name, value: '' } });
            }}
          >
            {Object.entries(w.authTypes).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          {auth.type !== 'none' && (
            <div className="grid gap-3 sm:grid-cols-2">
              {auth.type !== 'bearer' && (
                <Field label={auth.type === 'basic' ? w.user : auth.type === 'header' ? w.headerName : w.paramName}>
                  <input
                    className="field"
                    autoComplete="off"
                    required={auth.type !== 'basic'}
                    maxLength={100}
                    value={auth.name}
                    onChange={(e) => change({ auth: { ...auth, name: e.target.value } })}
                  />
                </Field>
              )}
              <Field label={w.password}>
                <input
                  className="field"
                  type="password"
                  autoComplete="new-password"
                  maxLength={500}
                  required={!(receiver.auth.hasValue && receiver.auth.type === auth.type)}
                  placeholder={receiver.auth.hasValue && receiver.auth.type === auth.type ? w.keep : ''}
                  value={auth.value}
                  onChange={(e) => change({ auth: { ...auth, value: e.target.value } })}
                />
              </Field>
            </div>
          )}
        </Block>

        <Block title={w.signature} help={w.signatureHelp}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={w.preset}>
              <select
                className="field"
                value={signature.provider}
                onChange={(e) => change({ signature: { ...signature, provider: e.target.value as ProviderSetting } })}
              >
                <option value="auto">{w.auto}</option>
                <option value="generic">{w.generic}</option>
                {PRESETS.map(([value, name]) => (
                  <option key={value} value={value}>
                    {name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={w.secret}>
              <input
                className="field"
                type="password"
                autoComplete="new-password"
                maxLength={500}
                placeholder={receiver.signature.hasSecret && signature.secret !== null ? w.keep : ''}
                value={signature.secret ?? ''}
                onChange={(e) => change({ signature: { ...signature, secret: e.target.value || undefined } })}
              />
            </Field>
            <Field label={w.signatureHeader}>
              <input
                className="field"
                required
                maxLength={100}
                value={signature.header}
                onChange={(e) => change({ signature: { ...signature, header: e.target.value } })}
              />
            </Field>
            {receiver.signature.hasSecret && (
              <button
                type="button"
                className="btn justify-self-start self-end !py-2.5"
                onClick={() => change({ signature: { ...signature, secret: null, required: false } })}
              >
                <Icon name="trash" />
                {w.forget}
              </button>
            )}
          </div>
          {settings.publicSecret && (
            <div>
              <p className="eyebrow mb-1">{w.secret} (demo)</p>
              <AddressBar url={settings.publicSecret} />
            </div>
          )}
          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              className="accent-signal h-5 w-5"
              checked={signature.required}
              onChange={(e) => change({ signature: { ...signature, required: e.target.checked } })}
            />
            {w.require}
          </label>
        </Block>

        <Block title={w.response} help={w.responseHelp}>
          <fieldset>
            <legend className="eyebrow mb-2">{w.methods}</legend>
            <div className="flex flex-wrap gap-2">
              {METHODS.map((method) => {
                const on = form.methods.includes(method);
                return (
                  <button
                    key={method}
                    type="button"
                    aria-pressed={on}
                    className={`rounded-lg border px-3 py-1.5 font-mono text-sm font-bold ${
                      on ? 'border-signal text-signal bg-raised' : 'border-line text-muted bg-inset'
                    }`}
                    onClick={() =>
                      change({
                        methods: on ? form.methods.filter((name) => name !== method) : [...form.methods, method],
                      })
                    }
                  >
                    {method}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={w.status}>
              <input
                className="field"
                type="number"
                min={200}
                max={599}
                required
                list="status-codes"
                value={response.status}
                onChange={(e) => change({ response: { ...response, status: Number(e.target.value) } })}
              />
              <datalist id="status-codes">
                {STATUSES.map((status) => (
                  <option key={status} value={status} />
                ))}
              </datalist>
            </Field>
            <Field label={w.delay}>
              <input
                className="field"
                type="number"
                min={0}
                max={settings.demo ? 10 : 30}
                step={0.5}
                required
                value={response.delayMs / 1000}
                onChange={(e) => change({ response: { ...response, delayMs: Math.round(Number(e.target.value) * 1000) } })}
              />
            </Field>
            <Field label={w.contentType}>
              <select
                className="field"
                value={response.contentType}
                onChange={(e) =>
                  change({ response: { ...response, contentType: e.target.value as ResponseContentType } })
                }
              >
                {CONTENT_TYPES.map((type) => (
                  <option key={type}>{type}</option>
                ))}
              </select>
            </Field>
          </div>
          <Field label={w.body}>
            <textarea
              className="field font-mono text-sm"
              rows={4}
              maxLength={4096}
              placeholder='{"received": true}'
              value={response.body}
              onChange={(e) => change({ response: { ...response, body: e.target.value } })}
            />
          </Field>
        </Block>

        <Block title={w.test} help={w.testHelp}>
          <div className="bg-inset border-line flex items-start gap-2 rounded-xl border p-3">
            <code className="min-w-0 flex-1 text-sm leading-6 break-all">
              {testCommand(`${location.origin}${settings.hookBase}/test`, form)}
            </code>
            <CopyButton value={testCommand(`${location.origin}${settings.hookBase}/test`, form)} />
          </div>
        </Block>

        <p className="text-muted text-sm">{w.memory}</p>

        <div className="bg-surface border-line sticky bottom-0 flex flex-wrap items-center gap-3 rounded-xl border p-3">
          <button type="submit" className="btn-primary">
            {w.save}
          </button>
          <button type="button" className="btn" onClick={() => void apply(api.resetReceiver)}>
            {w.reset}
          </button>
          <button type="button" className="btn" onClick={onBack}>
            {t.backToEvents}
          </button>
          <p role="status" className={`text-sm ${message?.failed ? 'text-fail' : 'text-ok'}`}>
            {message?.text ?? (dirty ? <span className="text-warn">{w.unsaved}</span> : null)}
          </p>
        </div>
      </form>
    </div>
  );
}
