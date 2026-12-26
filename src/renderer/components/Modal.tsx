import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from '../Icon';

export function Modal({ title, label, close, children, className = '', busy = false }: {
  title: string; label?: string; close: () => void; children: ReactNode; className?: string; busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} className={'connection-dialog ' + className} aria-label={label || title}
    onCancel={e => { e.preventDefault(); if (!busy) close(); }}>
    <div className="modal-heading">
      <h2>{title}</h2>
      <button type="button" className="btn icon" aria-label="关闭" disabled={busy} onClick={close}><Icon name="close" size={18}/></button>
    </div>
    {children}
  </dialog>;
}
