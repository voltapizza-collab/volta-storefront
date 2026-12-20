import { sfText } from "../../utils/storefrontLocale";
import "../../styles/DeliveryMethodSelector.css";

export function MethodIcon({ delivery }) {
  return (
    <svg aria-hidden="true" focusable="false" width="17" height="17" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {delivery ? <>
        <path d="M2 5h12v12H9m-6 0H2v-5m12-4h4l4 5v4h-1m-5 0h-2M1 9h6" />
        <circle cx="6" cy="17" r="2.5" /><circle cx="18.5" cy="17" r="2.5" />
      </> : <path d="M3 10l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0ZM5 13v7h14v-7m-9 7v-5h4v5" />}
    </svg>
  );
}

export default function DeliveryMethodSelector({ serviceMode, destination, scheduledLabel, onChange, compact = false }) {
  const delivery = serviceMode === "delivery";
  const caption = delivery ? sfText("Entrega a domicilio") : sfText("Recogida en tienda");
  const shortCaption = delivery ? sfText("A domicilio") : sfText("Recogida");
  return (
    <button type="button" className="sf-deliveryChoice" onClick={onChange}
      aria-label={sfText("Cambiar método de entrega. {}: {}{}", caption, destination, scheduledLabel ? `. ${scheduledLabel}` : "")}>
      <span className="sf-deliveryChoice__details">
        <span className="sf-deliveryChoice__caption">
          {compact && <MethodIcon delivery={delivery} />}
          {compact ? shortCaption : caption}
        </span>
        <strong className="sf-deliveryChoice__destination" title={compact ? destination : undefined}>{destination}</strong>
        {!compact && scheduledLabel && <span className="sf-deliveryChoice__schedule">{scheduledLabel}</span>}
      </span>
      <span className="sf-deliveryChoice__change">{sfText("Cambiar")}</span>
    </button>
  );
}
