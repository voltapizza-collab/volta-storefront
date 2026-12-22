import { useEffect, useRef, useState } from 'react';
import api from '../setupAxios';
import './AttendanceDialog.css';

function operationId() {
  if (window.crypto.randomUUID) return window.crypto.randomUUID();
  const bytes = window.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

function EntrySuccess({ detail, onClose }) {
  // The POS refreshes orders while this dialog is open. Keep the original deadline.
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => {
    const timer = window.setTimeout(() => close.current(), 800);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <p className="attendance-entrySuccess" role="status" aria-atomic="true">
      <svg aria-hidden="true" width="64" height="64" viewBox="0 0 64 64">
        <circle cx="32" cy="32" r="32" fill="#dcfce7" />
        <path d="M17 33l10 10 20-22" fill="none" stroke="#15803d" strokeWidth="6"
          strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <strong>Entrada registrada</strong>
      <span>{detail}</span>
    </p>
  );
}

function PunchNotice({ pending, message }) {
  return (
    <p
      className={`attendance-notice ${pending ? 'is-pending' : 'is-error'}`}
      role={pending ? 'status' : 'alert'}
      aria-atomic="true"
    >
      <svg aria-hidden="true" width="32" height="32" viewBox="0 0 32 32">
        <circle cx="16" cy="16" r="16" fill="currentColor" />
        <path d={pending ? 'M16 8v9l5 3' : 'M11 11l10 10M21 11L11 21'}
          fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <strong>{pending ? 'Fichaje sin confirmar' : 'Fichaje rechazado'}</strong>
      <span>{message || 'Pulsa «Consultar resultado» para comprobar si se registró.'}</span>
    </p>
  );
}

export default function AttendanceDialog({ session, onClose }) {
  const dialog = useRef(null);
  const busy = useRef(false);
  const storageKey = `attendance_pending_${session.partnerId}_${session.storeId}`;
  const [pending, setPending] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem(storageKey)) || null;
    } catch {
      return null;
    }
  });
  const [pin, setPin] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [confirmed, setConfirmed] = useState(null);
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  function keep(value) {
    setPending(value);
    if (value) sessionStorage.setItem(storageKey, JSON.stringify(value));
    else sessionStorage.removeItem(storageKey);
  }
  function confirmPunch(action, data) {
    if (!data?.at || !Number.isFinite(Date.parse(data.at))) {
      setMessage('Todavía sin registro. Vuelve a comprobarlo con el mismo PIN.');
      return;
    }
    const time = new Date(data.at).toLocaleTimeString('es', { timeZone: data.zone });
    keep(null);
    setPin('');
    setConfirmed(action);
    if (action === 'in') {
      setMessage(data.name ? `${data.name} · ${time}` : time);
    } else {
      setMessage(data.name ? `${data.name} · Salida registrada a las ${time}.` : `Fichaje registrado a las ${time}.`);
    }
  }
  async function check() {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setMessage('');
    try {
      const { data } = await api.post(
        '/api/attendance/operations/check',
        { operationId: pending.operationId },
        { timeout: 7000 },
      );
      confirmPunch(pending.action, data);
    } catch (error) {
      setMessage(error.response?.data?.error || 'Sin conexión. Consulta el resultado cuando vuelva la red.');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }
  async function send(action) {
    if (busy.current || !/^\d{6}$/.test(pin)) return;
    busy.current = true;
    setSaving(true);
    setMessage('');
    try {
      const operation = pending || { action, operationId: operationId() };
      keep(operation);
      const { data } = await api.post('/api/attendance/punches', { ...operation, pin }, { timeout: 7000 });
      confirmPunch(operation.action, data);
    } catch (error) {
      const status = error.response?.status;
      if (status >= 400 && status < 500 && status !== 408) {
        if (!pending) keep(null);
        setMessage(error.response?.data?.error || 'Revisa tu PIN o consulta al responsable.');
      } else {
        setMessage('Pulsa «Consultar resultado» para comprobar si se registró.');
      }
    } finally {
      busy.current = false;
      setSaving(false);
      setPin('');
    }
  }
  return (
    <dialog
      ref={dialog}
      className="pos-noticeDialog attendance-dialog"
      aria-label="Control horario"
      onCancel={onClose}
    >
      {confirmed === 'in' ? (
        <EntrySuccess detail={message} onClose={onClose} />
      ) : (
        <>
          <h2>Marcar jornada</h2>
          {!confirmed && (
            <>
              {saving ? (
                <p role="status">Comprobando fichaje…</p>
              ) : message || pending ? (
                <PunchNotice pending={pending} message={message} />
              ) : (
                <p>La entrada requiere un turno asignado en esta tienda. Puedes fichar hasta dos horas antes de empezar.</p>
              )}
              <label>
                PIN personal{' '}
                <input
                  autoFocus
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                />
              </label>
              {pending && (
                <button type="button" disabled={saving} onClick={check}>
                  Consultar resultado
                </button>
              )}
              <div>
                {['in', 'out']
                  .filter((a) => !pending || a === pending.action)
                  .map((a) => (
                    <button type="button" key={a} disabled={saving || pin.length !== 6} onClick={() => send(a)}>
                      {pending ? 'Comprobar ' : ''}
                      {a === 'in' ? 'Entrada' : 'Salida'}
                    </button>
                  ))}
              </div>
            </>
          )}
          {confirmed === 'out' && <p role="status">{message}</p>}
          <button type="button" onClick={onClose}>
            Cerrar
          </button>
        </>
      )}
    </dialog>
  );
}
