import { availableSizes } from './catalogPrices';

export function rewardProduct(menu, offer) {
  const variant = offer?.rewardVariant;
  if (!variant?.id || variant.id !== offer.rewardVariantId) return null;
  return menu.find(item => Number(item.pizzaId) === offer.rewardPizzaId &&
    item.variantIdsBySize?.[variant.size] === variant.id &&
    availableSizes(item).includes(variant.size) && !item.directDiscount?.isClearance) || null;
}

// The sole size code is still required for fulfilment, but adds no choice to the offer.
export const hasSingleRewardSize = offer =>
  offer?.rewardPizza?.selectSize?.length === 1 && offer.rewardPizza.selectSize[0] === offer.rewardVariant?.size;

export const rewardTitle = (name, offer) => {
  const variant = offer?.rewardVariant;
  const detail = variant?.description?.trim() || (!hasSingleRewardSize(offer) && variant?.size);
  return [name, detail].filter(Boolean).join(' — ');
};

export const matchesReward = (line, offer) => Boolean(offer?.rewardVariant &&
  Number(line.incentiveId) === offer.id && Number(line.pizzaId) === offer.rewardPizzaId &&
  Number(line.rewardPizzaId) === offer.rewardPizzaId && line.rewardVariantId === offer.rewardVariant.id);

export const cartRewardTitle = line =>
  rewardTitle(line.name, { rewardVariant: { size: line.size, description: line.sizeDescription } });
