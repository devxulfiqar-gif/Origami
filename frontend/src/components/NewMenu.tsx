import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../AppContext';
import { newActions } from '../data/newActions';
import { NewTaskDrawer } from './NewTaskDrawer';

/** Fired by the search to open the New task drawer. */
export const NEW_TASK_EVENT = 'origami:new-task';

/** "+ New" in the top bar: start any common record from any page. */
export function NewMenu() {
  const { can, authUser, toast } = useApp();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [task, setTask] = useState(false);
  const wrap = useRef<HTMLDivElement | null>(null);
  const actions = newActions(can, { internal: authUser?.tier === 'internal', superintendent: !!authUser?.isSuperintendent });

  useEffect(() => {
    const on = () => setTask(true);
    window.addEventListener(NEW_TASK_EVENT, on);
    return () => window.removeEventListener(NEW_TASK_EVENT, on);
  }, []);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); setOpen(false); } };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  if (actions.length === 0) return null;
  const pick = (to: string) => { setOpen(false); if (to === '#task') setTask(true); else navigate(to); };
  return (
    <div className="newmenu" ref={wrap}>
      <button type="button" className="newmenu-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)} title="Start something new">
        <span aria-hidden>+</span><span className="newmenu-word">New</span>
      </button>
      {open && (
        <div className="newmenu-pop" role="menu">
          {actions.map((a) => (
            <button type="button" role="menuitem" key={a.key} className="newmenu-item" onClick={() => pick(a.to)}>
              <b>{a.label}</b><span>{a.hint}</span>
            </button>
          ))}
        </div>
      )}
      {task && <NewTaskDrawer onClose={() => setTask(false)} onCreated={(c) => { setTask(false); toast(`✓ Task “${c?.subject || 'new task'}” created`); }} />}
    </div>
  );
}
