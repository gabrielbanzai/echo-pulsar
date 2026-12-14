import { useState } from 'react';
import { useI18n } from '../i18n';
import { Icon } from './ui';

/** Long lists are revealed in chunks so that a huge payload does not freeze the page. */
const CHUNK = 100;

function Primitive({ value }: { value: unknown }) {
  if (typeof value === 'string') return <span className="text-ok break-all">&quot;{value}&quot;</span>;
  if (typeof value === 'number') return <span className="text-signal">{value}</span>;
  if (typeof value === 'boolean') return <span className="text-echo-text">{String(value)}</span>;
  return <span className="text-muted">null</span>;
}

interface NodeProps {
  name: string | null;
  value: unknown;
  depth: number;
  openDepth: number;
}

function Node({ name, value, depth, openDepth }: NodeProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(depth < openDepth);
  const [limit, setLimit] = useState(CHUNK);
  const label = name !== null && <span className="text-ink font-semibold">{name}: </span>;

  if (value === null || typeof value !== 'object') {
    return (
      <div className="hover:bg-raised/60 rounded py-0.5 pr-2 pl-5">
        {label}
        <Primitive value={value} />
      </div>
    );
  }

  const entries = Object.entries(value);
  const [start, end] = Array.isArray(value) ? ['[', ']'] : ['{', '}'];

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="hover:bg-raised/60 flex w-full items-center gap-1 rounded py-0.5 text-left"
      >
        <Icon name="chevron" className={`text-muted h-4 w-4 transition-transform ${open ? 'rotate-90' : ''}`} />
        <span>
          {label}
          <span className="text-muted">
            {start}
            {!open && ` … ${end}`}
          </span>
          <span className="chip text-muted ml-2 !py-0 font-sans">{t.items(entries.length)}</span>
        </span>
      </button>
      {open && (
        <div className="border-line ml-2 border-l pl-3">
          {entries.slice(0, limit).map(([key, child]) => (
            <Node key={key} name={key} value={child} depth={depth + 1} openDepth={openDepth} />
          ))}
          {entries.length > limit && (
            <button type="button" className="text-signal ml-5 underline" onClick={() => setLimit(limit + CHUNK)}>
              {t.showMore(Math.min(CHUNK, entries.length - limit))}
            </button>
          )}
        </div>
      )}
      {open && <div className="text-muted pl-5">{end}</div>}
    </div>
  );
}

export function JsonTree({ value, openDepth }: { value: unknown; openDepth: number }) {
  return <Node name={null} value={value} depth={0} openDepth={openDepth} />;
}
