import { useState } from 'react';
const show = (at, zone) =>
  at
    ? new Date(at).toLocaleString('es', { timeZone: zone, dateStyle: 'short', timeStyle: 'short' })
    : 'Pendiente';

export default function Shift({ row, save, review, busy }) {
  const [editing, setEditing] = useState(false);
  const [at, setAt] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [rejection, setRejection] = useState('');
  const entryPending = row.entryReviewPending || row.entryReview?.status === 'PENDING';
  const exitPending = row.exitReviewPending || row.exitReview?.status === 'PENDING';
  const decide = (kind, decision, reason = '') => review({ kind, decision, reason, originalExit: row.exitedAt, revision: row.adjustments[0]?.id || 0 });
  const [reason, setReason] = useState('');
  return (
    <article className="staff-incident-item">
      <h4>Registro del {new Date(row.enteredAt).toLocaleDateString('es', { timeZone: row.zone })}</h4>
      <p>
        Entrada: {show(row.enteredAt, row.zone)}{row.exitedAt && <> · Salida: {show(row.exitedAt, row.zone)}</>}
      </p>
      {row.flaggedAt && <p>Cierre provisional del {show(row.flaggedAt, row.zone)}. {row.plannedEnd ? 'Fin previsto el ' + show(row.plannedEnd, row.zone) + '.' : 'Entrada sin turno asociado.'}
        {!row.exitedAt && !row.effectiveEnd && ' Puedes volver a fichar. Regulariza la salida con la hora real en Historial y correcciones.'}</p>}
      {entryPending && <div className="staff-review-actions"><span>{row.plannedStart ? 'Entrada anticipada. Inicio previsto: ' + show(row.plannedStart, row.zone) : 'Entrada sin turno previsto.'}</span>
        <button type="button" disabled={busy} onClick={() => decide('ENTRY', 'ACCEPTED')}>Aceptar registro</button></div>}
      {exitPending && <div className="staff-review-actions"><span>Salida posterior al cierre provisional.</span>
        <button type="button" disabled={busy} onClick={() => decide('EXIT', 'ACCEPTED')}>Aceptar salida</button>
        <button type="button" disabled={busy} onClick={() => setRejecting(!rejecting)}>Rechazar salida</button>
        {rejecting && <form onSubmit={async (e) => { e.preventDefault(); if (await decide('EXIT', 'REJECTED', rejection)) setRejecting(false); }}>
          <label>Motivo del rechazo<input required maxLength={500} value={rejection} onChange={(e) => setRejection(e.target.value)} /></label>
          <button disabled={busy || !rejection.trim()}>Confirmar rechazo</button>
        </form>}
      </div>}
      <details>
        <summary>Historial y correcciones</summary>
        <p>Salida original: {show(row.exitedAt, row.zone)}</p>
        {row.flaggedAt && <p>Incidencia por salida pendiente: {show(row.flaggedAt, row.zone)}</p>}
        {[row.entryReview, row.exitReview].filter(Boolean).map((r) => <p key={r.id}>
          {r.kind === 'ENTRY' ? 'Entrada' : 'Salida'}: {({ PENDING: 'Pendiente', ACCEPTED: 'Aceptada', REJECTED: 'Rechazada' })[r.status]}{r.decidedAt ? ' · ' + show(r.decidedAt, row.zone) + ' · ' + r.actor : ''}{r.reason ? ' · ' + r.reason : ''}
          {r.notificationSentAt ? ' · Aviso enviado al responsable' : r.status === 'PENDING' ? ' · Aviso pendiente de envío' : ''}
        </p>)}
        {row.adjustments.map((a) => (
          <p key={a.id}>
            {show(a.createdAt, row.zone)} · {a.actor} · Salida regularizada {show(a.correctedEnd, row.zone)} ·{' '}
            {a.reason}
          </p>
        ))}
        <button type="button" onClick={() => setEditing(!editing)}>
          Regularizar salida
        </button>
        {editing && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await save({ at, reason, revision: row.adjustments[0]?.id || 0, originalExit: row.exitedAt })
              )
                setEditing(false);
            }}
          >
            <label>
              Salida, con zona horaria
              <input
                required
                placeholder="2026-11-11T00:15:00+01:00"
                value={at}
                onChange={(e) => setAt(e.target.value)}
              />
            </label>
            <label>
              Motivo
              <input required maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
            </label>
            <button disabled={busy}>Guardar corrección</button>
          </form>
        )}
      </details>
    </article>
  );
}

