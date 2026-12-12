import { sfText } from "./storefrontLocale";

export function formatCouponValidity(secondsLeft) {
  if (!Number.isFinite(secondsLeft)) return sfText("No disponible");
  if (secondsLeft <= 0) return sfText("Caducado");
  if (secondsLeft >= 86400) {
    const days = Math.floor(secondsLeft / 86400);
    return `${days} ${days === 1 ? sfText("día") : sfText("días")}`;
  }
  const minutes = Math.ceil(secondsLeft / 60);
  return `${minutes} ${minutes === 1 ? sfText("minuto") : sfText("minutos")}`;
}
