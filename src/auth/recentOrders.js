// Short-lived access to confirmed orders only. Repeat receipts and pending
// Stripe attempts have different permissions and lifetimes.
const key = partnerId => "volta-tracking:" + partnerId;
const changed = "volta-tracking-changed";
const validId = id => Number.isSafeInteger(id) && id > 0;
const valid = order => validId(order?.saleId) && validId(order.storeId) &&
  /^WEB-[0-9A-F]{32}$/.test(order.orderCode) && Number.isSafeInteger(order.trackingUntil) &&
  order.trackingUntil > Date.now();

function replace(partnerId, orders) {
  try {
    if (orders.length) localStorage.setItem(key(partnerId), JSON.stringify(orders));
    else localStorage.removeItem(key(partnerId));
  } catch { /* The confirmation screen still has the direct link. */ }
}

export function recentOrders(partnerId) {
  if (!validId(partnerId)) return [];
  try {
    const saved = JSON.parse(localStorage.getItem(key(partnerId)) || "[]");
    if (!Array.isArray(saved)) return [];
    const orders = saved.filter(valid);
    if (orders.length !== saved.length) replace(partnerId, orders);
    return orders;
  } catch { return []; }
}

export function rememberOrder(partnerId, storeId, { saleId, orderCode, trackingUntil }) {
  const order = { storeId, saleId, orderCode, trackingUntil };
  if (!validId(partnerId) || !valid(order)) return;
  const previous = recentOrders(partnerId).filter(item => item.saleId !== saleId);
  replace(partnerId, [order, ...previous]);
  window.dispatchEvent(new Event(changed));
}

export function forgetOrder(partnerId, saleId) {
  replace(partnerId, recentOrders(partnerId).filter(item => item.saleId !== saleId));
  window.dispatchEvent(new Event(changed));
}

export function watchOrders(partnerId, refresh) {
  const storage = event => {
    if (!event.key || event.key === key(partnerId)) refresh();
  };
  window.addEventListener("storage", storage);
  window.addEventListener(changed, refresh);
  window.addEventListener("pageshow", refresh);
  return () => {
    window.removeEventListener("storage", storage);
    window.removeEventListener(changed, refresh);
    window.removeEventListener("pageshow", refresh);
  };
}
