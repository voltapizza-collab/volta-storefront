// Public store flags also apply to older partners that omit the optional fields.
export const storeAllowsPickup = store => store?.pickupEnabled !== false;
export const storeAllowsDelivery = store => store?.deliveryEnabled !== false;
export const takesOnlineOrders = store => Boolean(store) && store.active !== false &&
  store.acceptingOrders !== false && (storeAllowsPickup(store) || storeAllowsDelivery(store)) &&
  !["store_disabled", "reception_closed", "hours_missing"].includes(store.orderStatus);

const canScheduleOrder = availability => Boolean(availability?.acceptingOrders &&
  availability.requiresSchedule && availability.days?.some(day =>
    day.slots?.some(slot => Date.parse(slot.scheduledFor) > Date.now())));

const canOrderNowOrLater = (store, availability) => takesOnlineOrders(store) &&
  availability?.acceptingOrders && (availability.serviceOpen || canScheduleOrder(availability));

export function serviceOptions(store, availability) {
  const available = Boolean(canOrderNowOrLater(store, availability));
  const pickup = storeAllowsPickup(store);
  const delivery = storeAllowsDelivery(store);
  return { available, deliveryOnly: delivery && !pickup, showModes: available && pickup && delivery };
}
