export function sizeDescription(product, size) {
  const value = product?.descriptionBySize?.[size];
  return typeof value === 'string' ? value.trim() : '';
}

export function halfDescription(left, right, size) {
  const a = sizeDescription(left, size);
  const b = sizeDescription(right, size);
  return a === b ? a : [a && 'A · ' + a, b && 'B · ' + b].filter(Boolean).join(' / ');
}

// Repeated orders use the current catalog. Tickets use the saved line instead.
export function sizeLabel(line, products) {
  const { size, pizzaId, leftPizzaId, rightPizzaId } = line;
  if (!size || line.type === 'CUSTOM_BUILD' || line.source === 'custom') return size;
  const detail = leftPizzaId && rightPizzaId
    ? halfDescription(products.get(Number(leftPizzaId)), products.get(Number(rightPizzaId)), size)
    : sizeDescription(products.get(Number(pizzaId)), size);
  return detail ? size + ' · ' + detail : size;
}
