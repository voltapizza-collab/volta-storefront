import "../../styles/ViewOrderButton.css";

export default function ViewOrderButton({ count, total, onClick, busy }) {
  return <button type="button" className="sf-viewOrderBtn" onClick={onClick} disabled={!count || busy}
    aria-label={`Ver pedido, ${count} ${count === 1 ? "producto" : "productos"}, ${total}${busy ? ". Preparando pago" : ""}`}>
    <span className="sf-viewOrderBtn__count" aria-hidden="true">{count}</span>
    <span>{busy ? "Preparando pago…" : "Ver pedido"}</span>
    <strong>{total}</strong>
  </button>;
}
