import { isStorePaused } from "../../utils/storefrontServiceModes";
import { useCallback, useEffect, useRef, useState } from "react";
import { sfText, storefrontLocale } from "../../utils/storefrontLocale";

// The server supplies the local calendar days and the exact instants, including
// the store's time zone, holidays, lead time and operating windows.
export default function OrderScheduleDialog({
  availability, error, now, confirmed, continuing, retry, onCancel, onConfirm, onRemove, rejected, onInvalid, requestTitle, submitting,
}) {
  const [draft, setDraft] = useState(confirmed);
  const [date, setDate] = useState("");
  const enabled = !isStorePaused(availability) && availability?.acceptingOrders && !error;
  const days = (availability?.days || []).map(day => ({
    ...day,
    slots: day.slots.filter(slot => Date.parse(slot.scheduledFor) > now.getTime()),
  }));
  const chosenDay = days.find(day => day.slots.some(slot => slot.scheduledFor === draft));
  const active = days.find(day => day.date === date && day.slots.length) ||
    chosenDay || days.find(day => day.slots.length);
  const selected = chosenDay && chosenDay === active
    ? active.slots.find(slot => slot.scheduledFor === draft) : null;
  // One invalidation per opening, including a server rejection or a day
  // with no slots left. A failed availability request is not a lost slot.
  const reported = useRef(false);
  const invalid = rejected || Boolean(enabled && draft && !selected);
  const reportInvalid = useCallback(() => {
    if (reported.current) return;
    reported.current = true;
    onInvalid?.();
  }, [onInvalid]);
  useEffect(() => {
    if (invalid) reportInvalid();
  }, [invalid, reportInvalid]);
  const dateLabel = day => new Intl.DateTimeFormat(storefrontLocale, {
    day: "numeric", month: "short", timeZone: "UTC",
  }).format(new Date(day.date + "T12:00:00Z"));
  const canRemove = !requestTitle && confirmed && enabled && availability.serviceOpen && !availability.requiresSchedule;

  return (
    <div className="sf-modalOverlay" onClick={onCancel}>
      <div className="sf-modalCard sf-scheduleModal sf-orderSchedule" role="dialog" aria-modal="true"
        aria-label={requestTitle || sfText("Programar pedido")} onClick={event => event.stopPropagation()}
        onKeyDown={event => { if (event.key === "Escape") onCancel(); }}>
        <div className="sf-scheduleHead">
          <div><span>{sfText("Entrega o recogida")}</span><h3>{requestTitle || sfText("Programar pedido")}</h3></div>
          <button type="button" className="sf-modalCloseBtn" autoFocus aria-label={sfText("Cerrar programación")} onClick={onCancel}>×</button>
        </div>
        <div className="sf-schedule">
          <p>{requestTitle
            ? (availability && !availability.acceptingOrders
              ? sfText("La tienda no admite cambios de hora en este momento.")
              : sfText("La hora solo cambiará si la tienda acepta tu solicitud."))
            : availability?.status === "hours_missing"
            ? sfText("Esta tienda aún no tiene horarios disponibles. No se pueden programar pedidos; puedes volver al carrito o consultar la carta.")
            : isStorePaused(availability)
            ? sfText("Ahora no aceptamos pedidos inmediatos ni programados. Vuelve más tarde.")
            : availability?.acceptingOrders === false
            ? sfText("La tienda ha cerrado los pedidos online temporalmente.")
            : availability?.requiresSchedule
            ? sfText("Fuera de horario. Elige fecha y hora antes de pagar.")
            : sfText("Selecciona fecha y hora para tu pedido programado.")}</p>
          {availability?.timeZone && <small>{sfText("Horario de la tienda:")} {availability.timeZone}</small>}
          {error && <p role="alert">{error} <button type="button" onClick={retry}>{sfText("Reintentar")}</button></p>}
          {!availability && !error && <p>{sfText("Cargando horarios...")}</p>}
          {enabled && !active && <p className="sf-scheduleEmpty">{sfText("No hay franjas disponibles. Inténtalo más tarde.")}</p>}
          {enabled && active && <>
            <div className="sf-scheduleSection">
              <div className="sf-scheduleLabel">{sfText("Fecha")}</div>
              <div className="sf-scheduleDaysGrid">
                {days.map((day, index) => (
                  <button type="button" key={day.date} className={`sf-scheduleDayChip ${active === day ? "is-selected" : ""}`}
                    disabled={!day.slots.length} aria-pressed={active === day}
                    onClick={() => {
                      if (active !== day) { setDate(day.date); setDraft(null); }
                    }}>
                    {index === 0 ? sfText("Hoy") : index === 1 ? sfText("Mañana") : dateLabel(day)}
                  </button>
                ))}
              </div>
            </div>
            <div className="sf-scheduleSection">
              <div className="sf-scheduleLabel">{sfText("Hora")}</div>
              <div className="sf-scheduleHoursGrid">
                {active.slots.map(slot => (
                  <button type="button" key={slot.scheduledFor} className={`sf-scheduleHourChip ${selected === slot ? "is-selected" : ""}`}
                    aria-pressed={selected === slot}
                    onClick={() => { setDate(active.date); setDraft(slot.scheduledFor); }}>{slot.time}</button>
                ))}
              </div>
            </div>
          </>}
        </div>
        <div className="sf-scheduleFooter">
          {enabled && draft && !selected && active && <p role="alert">{sfText("La fecha ya no está disponible. Elige otra franja.")}</p>}
          {enabled && selected && <strong role="status">{sfText("Hora elegida · {} · {}", dateLabel(active), selected.time)}</strong>}
          {canRemove && <button type="button" className="sf-removeSchedule" onClick={onRemove}>{sfText("Quitar programación")}</button>}
          <button type="button" className="sf-secondaryBtn" onClick={onCancel}>{requestTitle ? sfText("Cancelar") : sfText("Volver al carrito")}</button>
          <button type="button" className="sf-primaryBtn" disabled={submitting || !enabled || !selected}
            onClick={() => {
              if (!enabled || !selected) return;
              if (Date.parse(draft) > Date.now()) onConfirm(draft);
              else reportInvalid();
            }}>
            {requestTitle ? (submitting ? sfText("Enviando…") : sfText("Enviar solicitud")) : sfText("Confirmar")}{continuing ? sfText(" y continuar") : ""}
          </button>
        </div>
      </div>
    </div>
  );
}
