import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { forgetOrder, recentOrders, watchOrders } from "../../auth/recentOrders";
import { sfText } from "../../utils/storefrontLocale";
import { getPosOrderCode } from "../../pos/orderDisplayCode";
import "./RecentOrders.css";

export default function RecentOrders({ partnerId, storeId }) {
  const [snapshot, setSnapshot] = useState(null);
  useEffect(() => {
    let timer;
    function refresh() {
      clearTimeout(timer);
      const orders = recentOrders(partnerId).filter(order => storeId === undefined || order.storeId === storeId);
      setSnapshot({ partnerId, storeId, orders });
      if (orders.length) {
        const until = Math.min(...orders.map(order => order.trackingUntil));
        timer = setTimeout(refresh, Math.min(2147483647, Math.max(0, until - Date.now())));
      }
    }
    const stop = watchOrders(partnerId, refresh);
    refresh();
    return () => { clearTimeout(timer); stop(); };
  }, [partnerId, storeId]);

  if (!snapshot?.orders.length || snapshot.partnerId !== partnerId || snapshot.storeId !== storeId) return null;
  return (
    <div className="sf-recentOrders">
      {snapshot.orders.map(({ saleId, orderCode }) => {
        const label = getPosOrderCode({ id: saleId, code: orderCode });
        const remove = sfText("Quitar el acceso a {} de este dispositivo", label);
        return (
          <div className="sf-recentOrder" key={saleId}>
            <Link to={`/seguimiento/${orderCode}`}>
              <span>{sfText("Mi pedido")} · {label}</span>
              <strong>{sfText("Ver seguimiento")}</strong>
            </Link>
            <button type="button" aria-label={remove} title={remove}
              onClick={() => forgetOrder(partnerId, saleId)}>×</button>
          </div>
        );
      })}
    </div>
  );
}
