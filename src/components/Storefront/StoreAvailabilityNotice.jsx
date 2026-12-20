import { isStorePaused } from "../../utils/storefrontServiceModes";
import { sfText, storefrontLocale } from "../../utils/storefrontLocale";
import { useEffect, useState } from "react";
import api from "../../services/api";
import "../../styles/StoreAvailabilityNotice.css";

// The server clock is authoritative, even if the device's date or timezone is wrong.
function untilClose(availability) {
  const serverTime = Date.parse(availability?.serverTime);
  return Date.parse(availability?.serviceClosesAt) - (Number.isFinite(serverTime) ? serverTime : Date.now());
}

export function serviceClosingLabel(availability) {
  if (!availability?.serviceOpen || !availability.acceptingOrders || availability.operationsPaused ||
      availability.hoursConfigured === false || !availability.timeZone) return "";
  const end = Date.parse(availability.serviceClosesAt);
  if (!(untilClose(availability) > 0)) return "";
  try {
    const timeZone = availability.timeZone;
    const time = new Intl.DateTimeFormat(storefrontLocale, { timeZone, hour: "2-digit", minute: "2-digit" }).format(end);
    const date = new Intl.DateTimeFormat(storefrontLocale, { timeZone, day: "numeric", month: "short" }).format(end);
    return sfText("Pedidos inmediatos hasta las {} · {} ({})", time, date, timeZone);
  } catch { return ""; }
}

export function refreshAtServiceClose(availability, onClose) {
  const delay = untilClose(availability);
  if (!availability?.serviceOpen || !(delay > 0) || delay > 2147483647) return undefined;
  const timer = window.setTimeout(onClose, delay);
  return () => window.clearTimeout(timer);
}

// Only the server decides opening hours, pauses and bookable slots.
export function availabilityCopy(availability, error) {
  if (error) return { title: sfText("Disponibilidad sin confirmar"), detail: sfText("No pudimos comprobar los horarios. Vuelve a intentarlo.") };
  if (!availability || typeof availability.serviceOpen !== "boolean") return { title: sfText("Comprobando disponibilidad…"), detail: "" };
  if (availability.status === "hours_missing") return { title: sfText("Horario pendiente de confirmar"), detail: sfText("Esta tienda aún no tiene horarios disponibles. Puedes consultar la carta; los pedidos están deshabilitados.") };
  if (isStorePaused(availability)) return { title: sfText("Pizzería en pausa"), detail: sfText("Ahora no aceptamos pedidos inmediatos ni programados. Vuelve más tarde.") };
  if (availability.acceptingOrders === false) return { title: sfText("Pedidos online cerrados"), detail: sfText("Esta tienda no admite pedidos online en este momento.") };
  if (availability.serviceOpen) return { title: sfText("Disponible ahora"), detail: serviceClosingLabel(availability) || sfText("Puedes pedir para ahora.") };
  const nextSlot = (availability.days || []).flatMap(day => day.slots || [])
    .filter(slot => Date.parse(slot.scheduledFor) > Date.now())
    .sort((a, b) => Date.parse(a.scheduledFor) - Date.parse(b.scheduledFor))[0];
  let nextLabel = "";
  if (nextSlot && availability.timeZone) {
    try {
      nextLabel = new Intl.DateTimeFormat(storefrontLocale, {
        timeZone: availability.timeZone, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
      }).format(new Date(nextSlot.scheduledFor));
    } catch { /* Do not invent a local time if the server timezone is invalid. */ }
  }
  return {
    title: sfText("Fuera de horario"),
    detail: nextLabel ? sfText("Puedes programar desde {} ({}).", nextLabel, availability.timeZone)
      : sfText("No hay horarios disponibles para programar. Puedes consultar la carta."),
  };
}

export function StoreAvailabilityNotice({ availability, error, storeName, onRetry, scheduledLabel }) {
  const copy = availabilityCopy(availability, error);
  return <div className="sf-availabilityNotice" role="status" aria-live="polite">
    {storeName && <span className="sf-availabilityNotice__store">{storeName}</span>}
    <strong>{copy.title}</strong>
    {copy.detail && <span>{copy.detail}</span>}
    {scheduledLabel && !isStorePaused(availability) && <span className="sf-availabilityNotice__schedule">{scheduledLabel}</span>}
    {error && onRetry && <button type="button" onClick={onRetry}>{sfText("Reintentar disponibilidad")}</button>}
  </div>;
}

export default function LiveStoreAvailability({ store, onAvailabilityChange }) {
  const [snapshot, setSnapshot] = useState(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    let request = 0;
    const refresh = async () => {
      const current = ++request;
      try {
        if (!store.id) throw new Error("Missing store");
        const availability = await api.get(`/api/checkout/availability/${store.id}`);
        if (typeof availability?.serviceOpen !== "boolean" || typeof availability?.acceptingOrders !== "boolean") throw new Error("Invalid availability");
        if (active && current === request) {
          setSnapshot({ id: store.id, availability });
          onAvailabilityChange?.(store.id, availability);
        }
      } catch {
        if (active && current === request) {
          setSnapshot({ id: store.id, error: true });
          onAvailabilityChange?.(store.id, null);
        }
      }
    };
    refresh();
    const timer = window.setInterval(refresh, 30000);
    const onVisible = () => { if (!document.hidden) refresh(); };
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false; window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [store.id, attempt, onAvailabilityChange]);
  const current = snapshot?.id === store.id ? snapshot : null;
  useEffect(() => refreshAtServiceClose(current?.availability, () => {
    setSnapshot(null);
    onAvailabilityChange?.(store.id, null);
    setAttempt(value => value + 1);
  }), [current, store.id, onAvailabilityChange]);
  return <StoreAvailabilityNotice storeName={store.storeName || store.slug} availability={current?.availability}
    error={current?.error} onRetry={() => { setSnapshot(null); setAttempt(value => value + 1); }} />;
}
