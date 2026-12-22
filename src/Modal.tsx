import { useEffect, useRef, type ReactNode } from 'react';

export default function Modal({ title, onClose, children }: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog ref={ref} className="sheet" aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <div className="sheet-head">
        <h2>{title}</h2>
        <button type="button" className="btn btn-quiet" onClick={onClose}>Закрити</button>
      </div>
      <div className="sheet-body">{children}</div>
    </dialog>
  );
}
