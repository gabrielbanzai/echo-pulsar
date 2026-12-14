import { useEffect, useRef } from 'react';
import { useI18n } from '../i18n';
import { Icon } from './ui';

export function ConfirmClear({ demo, onCancel, onConfirm }: { demo: boolean; onCancel: () => void; onConfirm: () => void }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      onCancel={onCancel}
      className="reveal card text-ink m-auto w-[min(28rem,92vw)] backdrop:bg-black/60"
    >
      <h2 className="text-xl font-semibold">{t.clearTitle}</h2>
      <p className="text-muted mt-2 text-sm">{t.clearBody}</p>
      {demo && <p className="text-warn mt-2 text-sm">{t.clearDemo}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className="btn" autoFocus onClick={onCancel}>
          {t.cancel}
        </button>
        <button type="button" className="btn-danger" onClick={onConfirm}>
          <Icon name="trash" />
          {t.confirmClear}
        </button>
      </div>
    </dialog>
  );
}
