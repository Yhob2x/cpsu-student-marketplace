import { useId, useLayoutEffect, useRef } from 'react';

import { LegacyButton } from '@/components/ui/legacy-button';

export type StoreConfirmationDetails = {
  title: string;
  subject?: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
};

export function StoreConfirmation({ details, onDismiss }: {
  details: StoreConfirmationDetails;
  onDismiss: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const subjectId = useId();
  const messageId = useId();

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    cancelRef.current?.focus();

    return () => dialog?.close();
  }, []);

  const dismiss = () => {
    dialogRef.current?.close();
    onDismiss();
  };

  return <dialog ref={dialogRef} className="store-confirmation" role="alertdialog"
    aria-labelledby={titleId} aria-describedby={details.subject ? `${subjectId} ${messageId}` : messageId}
    onCancel={event => { event.preventDefault(); dismiss(); }}>
    <h2 id={titleId}>{details.title}</h2>
    {details.subject && <p id={subjectId} className="store-confirmation-subject">{details.subject}</p>}
    <p id={messageId} className="store-confirmation-message">{details.message}</p>
    <div className="store-confirmation-actions">
      <LegacyButton ref={cancelRef} type="button" className="ghost" onClick={dismiss}>{details.cancelLabel ?? 'Cancel'}</LegacyButton>
      <LegacyButton type="button" className="store-confirmation-confirm" onClick={() => {
        dismiss();
        details.onConfirm();
      }}>{details.confirmLabel}</LegacyButton>
    </div>
  </dialog>;
}
