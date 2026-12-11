import "../../styles/DeliveryMethodSelector.css";

export default function DeliveryMethodSelector({ serviceMode, destination, scheduledLabel, onChange }) {
  const caption = serviceMode === "delivery" ? "Entrega a domicilio" : "Recogida en tienda";
  return (
    <button type="button" className="sf-deliveryChoice" onClick={onChange}
      aria-label={`Cambiar método de entrega. ${caption}: ${destination}${scheduledLabel ? `. ${scheduledLabel}` : ""}`}>
      <span className="sf-deliveryChoice__details">
        <span className="sf-deliveryChoice__caption">{caption}</span>
        <strong className="sf-deliveryChoice__destination">{destination}</strong>
        {scheduledLabel && <span className="sf-deliveryChoice__schedule">{scheduledLabel}</span>}
      </span>
      <span className="sf-deliveryChoice__change">Cambiar</span>
    </button>
  );
}
