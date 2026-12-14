import type { SignatureStatus } from '../../shared/types';
import type { Lang } from './i18n';

export function statusTone(status: number | null): string {
  if (status === null) return 'text-muted';
  if (status === 0 || status >= 500) return 'text-fail';
  if (status >= 400) return 'text-warn';
  if (status >= 300) return 'text-signal';
  return 'text-ok';
}

export const signatureTone: Record<SignatureStatus, string> = {
  valid: 'text-signal',
  invalid: 'text-fail',
  missing: 'text-warn',
  unconfigured: 'text-muted',
};

export function methodTone(method: string): string {
  if (method === 'GET') return 'text-ok';
  if (method === 'POST') return 'text-signal';
  if (method === 'PUT') return 'text-warn';
  if (method === 'DELETE') return 'text-fail';
  return 'text-echo-text';
}

const locale = (lang: Lang) => (lang === 'pt' ? 'pt-BR' : 'en-US');

export function formatDateTime(iso: string, lang: Lang): string {
  return new Date(iso).toLocaleString(locale(lang));
}

export function timeAgo(iso: string, now: number, lang: Lang): string {
  const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  const relative = new Intl.RelativeTimeFormat(locale(lang), { numeric: 'auto', style: 'short' });
  if (seconds < 60) return relative.format(-seconds, 'second');
  if (seconds < 3600) return relative.format(-Math.floor(seconds / 60), 'minute');
  if (seconds < 86_400) return relative.format(-Math.floor(seconds / 3600), 'hour');
  return relative.format(-Math.floor(seconds / 86_400), 'day');
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** The personal inbox id is noise when reading a list of events. */
export const shortPath = (path: string) => path.replace(/^\/hook\/s\/[a-f0-9]{32}/, '/hook/…');
