import { useState, type ReactNode } from 'react';
import { useI18n } from '../i18n';

const paths = {
  send: 'M22 2 11 13M22 2l-7 20-4-9-9-4z',
  book: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V2H6.5A2.5 2.5 0 0 0 4 4.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5',
  trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6',
  sliders: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  check: 'M20 6 9 17l-5-5',
  close: 'M18 6 6 18M6 6l12 12',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  replay: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5',
  data: 'M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5a2 2 0 0 0 2 2h1M16 21h1a2 2 0 0 0 2-2v-5a2 2 0 0 1 2-2 2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  chevron: 'M9 18l6-6-6-6',
};

export function Icon({ name, className = 'h-4 w-4' }: { name: keyof typeof paths; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}

export function CopyButton({ value, label, className = 'btn' }: { value: string; label?: string; className?: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // Plain HTTP on another host has no clipboard API.
      const area = Object.assign(document.createElement('textarea'), { value });
      document.body.append(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  }

  return (
    <button type="button" className={className} onClick={() => void copy()} aria-label={label ?? t.copy} title={t.copy}>
      <Icon name={copied ? 'check' : 'copy'} className={`h-4 w-4 ${copied ? 'text-ok' : ''}`} />
      {label && <span>{copied ? t.copied : label}</span>}
    </button>
  );
}

export function AddressBar({ url }: { url: string }) {
  return (
    <div className="bg-inset border-line flex items-center gap-2 rounded-xl border py-1.5 pr-1.5 pl-4">
      <code className="text-signal min-w-0 flex-1 truncate text-sm" title={url}>
        {url}
      </code>
      <CopyButton value={url} />
    </div>
  );
}

export function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="bg-surface border-line rounded-2xl border px-4 py-3">
      <p className="eyebrow">{label}</p>
      <div className="mt-1 text-base font-semibold">{children}</div>
    </div>
  );
}
