import { createRoot } from 'react-dom/client';
import { Icon } from '../Icon';

interface Prompt {
  title: string;
  message: string;
  action?: string;
  warning?: string;
  icon?: 'terminal' | 'trash' | 'settings' | 'file' | 'copy';
}

export function confirmAction({ title, message, action, warning, icon = 'terminal' }: Prompt) {
  return new Promise<boolean>(resolve => {
    const dialog = document.createElement('dialog');
    dialog.className = 'confirm-action';
    dialog.setAttribute('aria-labelledby', 'confirm-title');
    dialog.setAttribute('aria-describedby', 'confirm-message');
    document.body.append(dialog);
    const root = createRoot(dialog);
    dialog.onclose = () => {
      root.unmount();
      dialog.remove();
      resolve(dialog.returnValue === 'yes');
    };
    dialog.onclick = event => { if (event.target === dialog) dialog.close(); };
    root.render(<div ref={node => { if (node && !dialog.open) dialog.showModal(); }}>
      <div className="confirm-title">
        <Icon name={icon} size={21} />
        <h2 id="confirm-title">{title}</h2>
      </div>
      <div id="confirm-message">
        <p>{message}</p>
        {warning && <p className="confirm-warning">{warning}</p>}
      </div>
      <div className="flex justify-end gap-2">
        {action && <button className="btn" onClick={() => dialog.close()}>取消</button>}
        <button className={icon === 'trash' || warning ? 'btn destructive' : 'btn primary'}
          onClick={() => dialog.close('yes')}>{action || '知道了'}</button>
      </div>
    </div>);
  });
}
