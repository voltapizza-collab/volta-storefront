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
  const [confirmed, setConfirmed] = useState(false);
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
  async function check() {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      const { data } = await api.post(
        '/api/attendance/operations/check',
        { operationId: pending.operationId },
        { timeout: 7000 },
      );
      if (data.at) {
        keep(null);
        setConfirmed(true);
        setPin('');
        setMessage(
          'Fichaje registrado a las ' +
            new Date(data.at).toLocaleTimeString('es', { timeZone: data.zone }) +
            '.',
        );
      } else {
        setMessage('Todavía sin registro. Reintenta con el mismo PIN y la misma operación.');
      }
    } catch {
      setMessage('Sin conexión para comprobar el resultado.');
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
      keep(null);
      setConfirmed(true);
      setMessage(
        `${data.name} · ${action === 'in' ? 'Entrada' : 'Salida'} registrada a las ${new Date(data.at).toLocaleTimeString('es', { timeZone: data.zone })}.`,
      );
    } catch (error) {
      const status = error.response?.status;
      if (status && status < 500 && !pending) keep(null);
      setMessage(
        error.response?.data?.error || 'Fichaje sin confirmar. Repite con el mismo PIN para comprobarlo.',
      );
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
      <h2>Marcar jornada</h2>
      {!confirmed && (
        <>
          <p>La entrada requiere un turno asignado en esta tienda. Puedes fichar hasta dos horas antes de empezar.</p>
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
            <>
              <p>Operación pendiente de confirmación.</p>
              <button type="button" disabled={saving} onClick={check}>
                Consultar resultado
              </button>
            </>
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
      {message && <p role="status">{message}</p>}
      <button type="button" onClick={onClose}>
        Cerrar
      </button>
    </dialog>
  );
}
