import { useEffect, useId, useRef, type ReactNode } from "react";

export function Dialog({ title, children, onClose, busy = false }: {
  title: string; children: ReactNode; onClose: () => void; busy?: boolean;
}) {
  const label = useId();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const savedFocus = document.activeElement;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");

    return () => {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
      if (savedFocus instanceof HTMLElement && savedFocus.isConnected) savedFocus.focus();
    };
  }, []);

  return (
    <dialog ref={ref} className="dialog" aria-modal="true" aria-labelledby={label} onCancel={(event) => {
      event.preventDefault();
      if (!busy) onClose();
    }}>
      <div className="dialog-header">
        <h2 id={label}>{title}</h2>
        <button type="button" className="icon-button" aria-label="Close dialog" onClick={onClose} disabled={busy}>×</button>
      </div>
      {children}
    </dialog>
  );
}
