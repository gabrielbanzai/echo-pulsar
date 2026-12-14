import type { SignatureStatus } from '../../shared/types';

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

export const signatureLabel: Record<SignatureStatus, string> = {
  valid: 'HMAC valid',
  invalid: 'HMAC invalid',
  missing: 'HMAC missing',
  unconfigured: 'HMAC not checked',
};

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour12: false });
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function decodeBase64(value: string): string {
  const bytes = Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}
