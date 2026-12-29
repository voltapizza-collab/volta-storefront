import { availableSizes } from './catalogPrices';

export function rewardProduct(menu, offer) {
  const variant = offer?.rewardVariant;
  if (!variant?.id || variant.id !== offer.rewardVariantId) return null;
  return menu.find(item => Number(item.pizzaId) === offer.rewardPizzaId &&
    item.variantIdsBySize?.[variant.size] === variant.id &&
    availableSizes(item).includes(variant.size) && !item.directDiscount?.isClearance) || null;
}

export const rewardTitle = (name, variant) =>
  [name, variant?.description || variant?.size].filter(Boolean).join(' — ');

export const matchesReward = (line, offer) => Boolean(offer?.rewardVariant &&
  Number(line.incentiveId) === offer.id && Number(line.pizzaId) === offer.rewardPizzaId &&
  Number(line.rewardPizzaId) === offer.rewardPizzaId && line.rewardVariantId === offer.rewardVariant.id);

export const cartRewardTitle = line =>
  rewardTitle(line.name, { size: line.size, description: line.sizeDescription });
