import type { SignatureStatus } from '../../../shared/types';
import { signatureTone } from '../format';
import { useI18n } from '../i18n';

const marks: Record<SignatureStatus, string> = {
  valid: 'M14 20l4 4 8-9',
  invalid: 'M15 15l10 10M25 15L15 25',
  missing: 'M20 13v9M20 27v.5',
  unconfigured: 'M15 20h10',
};

export function HmacSeal({ status, className = 'h-12 w-12' }: { status: SignatureStatus; className?: string }) {
  const { t } = useI18n();
  return (
    <svg
      key={status}
      viewBox="0 0 40 40"
      className={`shrink-0 overflow-visible ${className} ${signatureTone[status]}`}
      role="img"
      aria-label={t.signature[status]}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {status === 'valid' && <circle className="seal-halo" cx="20" cy="20" r="19" strokeWidth="1" opacity="0.7" />}
      {status === 'invalid' && <circle className="seal-alarm" cx="20" cy="20" r="18" />}
      <path d="M20 4l13 5v9c0 9-6 15-13 18-7-3-13-9-13-18V9z" />
      <path d={marks[status]} />
    </svg>
  );
}
