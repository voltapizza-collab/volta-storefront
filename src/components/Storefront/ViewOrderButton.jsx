import { useId } from "react";
import { sfText } from "../../utils/storefrontLocale";
import "../../styles/ViewOrderButton.css";

export default function ViewOrderButton({ count, total, onClick, busy, minimumHint }) {
  const hintId = useId();
  return <button type="button" className="sf-viewOrderBtn" onClick={onClick} disabled={!count || busy}
    aria-describedby={minimumHint ? hintId : undefined}
    aria-label={sfText("Ver pedido, {} {}, {}{}", count, count === 1 ? sfText("producto") : sfText("productos"), total, busy ? sfText(". Preparando pago") : "")}>
    <span className="sf-viewOrderBtn__count" aria-hidden="true">{count}</span>
    <span className="sf-viewOrderBtn__label">
      {busy ? sfText("Preparando pago…") : sfText("Ver pedido")}
      {minimumHint && <small id={hintId}>{minimumHint}</small>}
    </span>
    <strong>{total}</strong>
  </button>;
}
