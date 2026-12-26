import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export function nextReception(orders, now) {
  const waiting = orders.filter(order => order.reception?.state === "WAITING" &&
    Date.parse(order.reception.startsAt) <= now && (!order.reception.deadline || Date.parse(order.reception.deadline) > now));
  waiting.sort((a, b) => Date.parse(a.reception.deadline) - Date.parse(b.reception.deadline) || a.id - b.id);
  return waiting[0] || null;
}

export function ReceptionTimer({ deadline, now }) {
  if (!deadline) return null;
  const left = Math.max(0, Math.ceil((Date.parse(deadline) - now) / 1000));
  return <span className={"pos-receptionClock" + (left <= 60 ? " urgent" : "")} role="timer">
    {String(Math.floor(left / 60)).padStart(2, "0")}:{String(left % 60).padStart(2, "0")}
    <small>para aceptar</small>
  </span>;
}

export default function ReceptionMenu({ order, code, busy, onDecision, alert = false }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const menu = useRef(null);
  const dialog = useRef(null);
  useEffect(() => {
    if (!open) return;
    const dismiss = e => { if (!menu.current?.contains(e.target) || e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", dismiss);
    };
  }, [open]);
  if (!order.reception || order.processed || !["WAITING","ACCEPTED"].includes(order.reception.state)) return null;
  const refund = order.paymentMode !== "cash" || order.boost?.meta?.paymentMode === "stripe_boost_checkout";
  return <div ref={menu} className={"pos-receptionActions" + (alert ? " in-notice" : "")}>
    <button className="pos-receptionDots" type="button" aria-label="Opciones del pedido" aria-expanded={open}
      disabled={busy} onClick={() => setOpen(v => !v)}>⋯</button>
    {open && <button className="pos-receptionOption" type="button" onClick={() => {
      setOpen(false);
      setError("");
      dialog.current.showModal();
    }}>Rechazar pedido</button>}
    {createPortal(<dialog className="pos-rejectDialog" ref={dialog} aria-label="Rechazar pedido"
      onCancel={e => { if (busy) e.preventDefault(); }}>
      <form onSubmit={async e => {
        e.preventDefault();
        if (busy || !reason || (reason === "other" && !note.trim())) return;
        const result = await onDecision(order, { action: "reject", expectedState: order.reception.state, reason, note: note.trim() });
        if (result) setError(result);
        else dialog.current?.close();
      }}>
        <small>{code}</small>
        <h2>Rechazar pedido</h2>
        <fieldset disabled={busy}>
          <legend>Motivo de la incidencia</legend>
          {[["kitchen","Incidencia en cocina"],["delivery","Problema con el reparto"],["other","Otro motivo"]].map(([value,label]) =>
            <label key={value}><input type="radio" name="reason" value={value} checked={value === reason}
              onChange={() => setReason(value)} />{label}</label>)}
          <label className="pos-rejectNote">{reason === "other" ? "Describe el motivo" : "Observaciones (opcional)"}
            <textarea maxLength={400} rows={2} value={note} onChange={e => setNote(e.target.value)} />
          </label>
        </fieldset>
        <p>Se registrará en Movimientos. {refund ? "Se solicitará la devolución de los cobros, incluido el Boost pagado." : "No se cobrará el pedido en efectivo."}</p>
        {error && <p role="alert">{error}</p>}
        <button type="submit" disabled={busy || !reason || (reason === "other" && !note.trim())}>
          {busy ? "Confirmando…" : "Confirmar rechazo"}
        </button>
        <button type="button" disabled={busy} onClick={() => dialog.current.close()}>Volver</button>
      </form>
    </dialog>,document.body)}
  </div>;
}
