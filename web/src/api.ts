import type {
  EventDetail,
  EventSummary,
  ProviderSetting,
  ReceiverInput,
  ReplayInput,
  ReplayRecord,
  SettingsView,
  VerifyResult,
} from '../../shared/types';

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  const payload = text ? (JSON.parse(text) as unknown) : null;
  if (!response.ok) {
    const failure = payload as { error?: string; message?: string } | null;
    throw new Error(failure?.message ?? failure?.error ?? `Request failed with status ${response.status}.`);
  }
  return payload as T;
}

export interface SignatureInput {
  provider?: ProviderSetting;
  header?: string;
  secret?: string;
}

export const api = {
  settings: () => request<SettingsView>('GET', '/api/settings'),
  saveReceiver: (input: ReceiverInput) => request<SettingsView>('PUT', '/api/receiver', input),
  resetReceiver: () => request<SettingsView>('DELETE', '/api/receiver'),
  events: async (search: string) =>
    (await request<{ events: EventSummary[] }>('GET', `/api/events?q=${encodeURIComponent(search)}`)).events,
  event: (id: string) => request<EventDetail>('GET', `/api/events/${id}`),
  clear: () => request<null>('DELETE', '/api/events'),
  remove: (id: string) => request<null>('DELETE', `/api/events/${id}`),
  verify: (id: string, input: SignatureInput) => request<VerifyResult>('POST', `/api/events/${id}/verify`, input),
  replay: (id: string, input: ReplayInput) => request<ReplayRecord>('POST', `/api/events/${id}/replay`, input),
};
