import { useRef, useState } from "react";
import { flushSync } from "react-dom";

interface DeleteConfirmationProps {
  label: string;
  confirmLabel: string;
  cancelLabel?: string;
  ariaLabel?: string;
  confirmAriaLabel?: string;
  busy: boolean;
  onConfirm: () => Promise<void>;
}

export function DeleteConfirmation({
  label,
  confirmLabel,
  cancelLabel = "Abbrechen",
  ariaLabel,
  confirmAriaLabel,
  busy,
  onConfirm,
}: DeleteConfirmationProps) {
  const [armed, setArmed] = useState(false);
  const submitting = useRef(false);
  const group = useRef<HTMLSpanElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);

  function cancel() {
    if (submitting.current) return;
    flushSync(() => setArmed(false));
    trigger.current?.focus();
  }

  async function activate() {
    if (busy || submitting.current) return;
    if (!armed) {
      flushSync(() => setArmed(true));
      cancelButton.current?.focus();
      return;
    }
    submitting.current = true;
    try {
      await onConfirm();
    } finally {
      submitting.current = false;
      if (group.current) {
        const returnFocus = group.current.contains(document.activeElement);
        flushSync(() => setArmed(false));
        if (returnFocus) trigger.current?.focus();
      }
    }
  }

  return (
    <span
      className="delete-confirmation"
      ref={group}
      onBlur={(event) => {
        if (!submitting.current && !event.currentTarget.contains(event.relatedTarget))
          setArmed(false);
      }}
      onKeyDown={(event) => {
        if (armed && event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          cancel();
        }
      }}
    >
      <button
        type="button"
        className="secondary danger"
        ref={trigger}
        aria-label={armed ? confirmAriaLabel : ariaLabel}
        aria-disabled={busy}
        onClick={() => void activate()}
      >
        {armed ? confirmLabel : label}
      </button>
      {armed && (
        <button
          type="button"
          className="secondary"
          ref={cancelButton}
          aria-disabled={busy}
          onClick={cancel}
        >
          {cancelLabel}
        </button>
      )}
    </span>
  );
}
