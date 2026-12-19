import { availableSizes } from './catalogPrices';
import { getDeliveryBlocks, isPizzaCategory } from './fulfillmentPolicy';

// Only suggest one unit at a stable catalog price. Reuse the same store menu
// and fulfillment lines as checkout. Do not fetch a separate recommendations feed.
export function minimumOptions(menu, missing, lines, delivery, partner, blockSize, now) {
  const options = [];
  const units = lines.reduce((sum, line) => sum + (line.deliveryUnits || 0) * (line.qty || 1), 0);
  const max = Number(partner?.deliveryMaxPizzasPerOrder);
  const addsBlock = delivery && partner?.deliveryPricingMode !== 'VARIABLE' &&
    getDeliveryBlocks([...lines, {deliveryUnits: 1}], blockSize).totalBlocks >
    getDeliveryBlocks(lines, blockSize).totalBlocks;
  const skipPizza = delivery && (addsBlock || (max > 0 && units >= max));
  for (const item of menu) {
    if (!item.pizzaId || !item.name || item.available === false || item.directDiscount || item.trendingPricing ||
        (item.launchAt && Date.parse(item.launchAt) > now) ||
        (item.availableUntil && Date.parse(item.availableUntil) <= now) ||
        (skipPizza && isPizzaCategory(item.category))) continue;

    const inCart = lines.filter(line => Number(line.pizzaId) === Number(item.pizzaId));
    if (inCart.some(line => line.availabilityRejected) ||
        (Number(item.stock) > 0 && inCart.reduce((n, l) => n + Number(l.qty || 1), 0) >= Number(item.stock))) continue;

    let best;
    for (const size of availableSizes(item)) {
      const price = Number(item.priceBySize[size]);
      if (Math.round(price * 100) < Math.round(missing * 100)) continue;
      if (!best || price < best.price) best = {item, size, price};
    }
    if (best) options.push(best);
  }
  return options.sort((a, b) => a.price - b.price).slice(0, 2);
}
