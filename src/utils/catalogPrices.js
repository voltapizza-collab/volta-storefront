// Only configured sizes can be sold. Price fields for deselected sizes may
// remain in the editor and must never implicitly re-enable a size.
export function validPrice(value) {
  if (typeof value !== 'number' && !(typeof value === 'string' && /^\d*\.?\d+$/.test(value.trim()))) return false;
  const cents = Math.round(Number(value) * 100);
  return Number.isSafeInteger(cents) && cents > 0;
}

export function pricedSizes(product) {
  const sizes = Array.isArray(product?.selectSize) ? product.selectSize : [];
  return [...new Set(sizes)].filter(size =>
    typeof size === 'string' && size.trim() && validPrice(product.priceBySize?.[size]));
}

export function completePrices(selectSize, priceBySize) {
  return Array.isArray(selectSize) && selectSize.length > 0 &&
    pricedSizes({ selectSize, priceBySize }).length === selectSize.length;
}

export function availableSizes(product) {
  if (!product?.directDiscount || !product.originalPriceBySize) return pricedSizes(product);
  return pricedSizes({ ...product, priceBySize: product.originalPriceBySize }).filter(size => {
    const price = product.priceBySize?.[size];
    return price === 0 || validPrice(price);
  });
}

// Keep rotating prices, the picker and the cart on the same set of sizes,
// even when refreshing an older menu response.
export function pricedMenu(items) {
  if (!Array.isArray(items)) return [];
  return items.flatMap(item => {
    const base = item?.trendingPricing?.basePriceBySize;
    const sizes = availableSizes(item).filter(size => !base || validPrice(base[size]));
    if (!sizes.length) return [];
    const select = prices => Object.fromEntries(sizes.map(size => [size, prices[size]]));
    return [{
      ...item, selectSize: sizes, priceBySize: select(item.priceBySize),
      ...(item.originalPriceBySize && { originalPriceBySize: select(item.originalPriceBySize) }),
      ...(base && { trendingPricing: { ...item.trendingPricing, basePriceBySize: select(base) } }),
    }];
  });
}
