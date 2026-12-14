// Share the existing per-business pickup history with the storefront entrance.
const historyKey = partnerSlug => `volta-pickup-stores:${partnerSlug}`;

export function readRecentStores(partnerSlug) {
  if (!partnerSlug) return [];
  try {
    const saved = JSON.parse(window.localStorage.getItem(historyKey(partnerSlug)) || "[]");
    return Array.isArray(saved) ? saved.filter(slug => typeof slug === "string" && slug).slice(0, 3) : [];
  } catch {
    return [];
  }
}

export function rememberStore(partnerSlug, storeSlug) {
  const previous = readRecentStores(partnerSlug);
  if (!partnerSlug || !storeSlug) return previous;
  const next = [storeSlug, ...previous.filter(slug => slug !== storeSlug)].slice(0, 3);
  try {
    window.localStorage.setItem(historyKey(partnerSlug), JSON.stringify(next));
  } catch {
    // Selecting a store must still work when browser storage is blocked.
  }
  return next;
}
