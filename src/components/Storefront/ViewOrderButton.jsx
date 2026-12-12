import { sfText } from "../../utils/storefrontLocale";
import "../../styles/ViewOrderButton.css";

export default function ViewOrderButton({ count, total, onClick, busy }) {
  return <button type="button" className="sf-viewOrderBtn" onClick={onClick} disabled={!count || busy}
    aria-label={sfText("Ver pedido, {} {}, {}{}", count, count === 1 ? sfText("producto") : sfText("productos"), total, busy ? sfText(". Preparando pago") : "")}>
    <span className="sf-viewOrderBtn__count" aria-hidden="true">{count}</span>
    <span>{busy ? sfText("Preparando pago…") : sfText("Ver pedido")}</span>
    <strong>{total}</strong>
  </button>;
}
