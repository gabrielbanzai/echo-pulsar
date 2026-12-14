export type Provider = 'generic' | 'github' | 'stripe';
export type ProviderSetting = Provider | 'auto';
export type SignatureStatus = 'valid' | 'invalid' | 'missing' | 'unconfigured';

export type Pair = [name: string, value: string];

export interface VerifyResult {
  status: SignatureStatus;
  provider: Provider;
  header: string;
  detail: string;
}

export interface ReplayResponse {
  status: number;
  headers: Pair[];
  body: string;
  truncated: boolean;
}

export interface ReplayRecord {
  id: string;
  at: string;
  url: string;
  method: string;
  headers: Pair[];
  bodyBase64: string;
  edited: boolean;
  resigned: boolean;
  latencyMs: number;
  response: ReplayResponse | null;
  error: string | null;
}

export interface CapturedEvent {
  id: string;
  /** Inbox that owns the event on a shared demo; absent on local instances. */
  owner?: string;
  receivedAt: string;
  method: string;
  path: string;
  query: Pair[];
  headers: Pair[];
  bodyBase64: string;
  size: number;
  replays: ReplayRecord[];
}

export interface EventSummary {
  id: string;
  receivedAt: string;
  method: string;
  path: string;
  size: number;
  signature: SignatureStatus;
  /** HTTP status of the latest replay, 0 when it got no response, null when never replayed. */
  lastStatus: number | null;
  replayCount: number;
  /** Best guess at what the webhook is about, such as "issues.opened" or "invoice.paid". */
  label: string | null;
}

export interface EventDetail extends CapturedEvent {
  /** Null when the body is not valid UTF-8. */
  bodyText: string | null;
  signature: VerifyResult;
}

export interface SettingsView {
  provider: ProviderSetting;
  header: string;
  hasSecret: boolean;
  defaultTarget: string;
  demo: boolean;
  maxEvents: number;
  version: string;
  /** Set only for the well-known demo secret, so that visitors can sign real webhooks with it. */
  publicSecret: string | null;
  /** Path webhooks are sent to: "/hook", or a personal "/hook/s/<inbox>" on a shared demo. */
  hookBase: string;
}

export interface ReplayInput {
  url: string;
  method?: string;
  headers?: Pair[];
  bodyText?: string;
  resign?: boolean;
}
