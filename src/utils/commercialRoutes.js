const { buildCommercialSeo, ORIGIN } = require('./commercialSeo');

const reserved = new Set(['admin', 'api', 'backoffice', 'global-manager', 'onboarding', 'pos', 'recursos', 'static']);
const legacyGames = new Map([['jugar', 'winning-number'], ['perfect-timing', 'perfect-timing']]);
const slug = /^[\p{L}\d_-]{1,191}$/u;
const itemKeys = [
  ['product', 'productId'], ['promo', 'promoId'], ['incentive', 'incentiveId'],
];

function linkedItem(params) {
  for (const [kind, field] of itemKeys) {
    const key = params.get(field);
    if (/^[1-9]\d{0,9}$/.test(key)) return { kind, key, field };
  }
  return null;
}

function commercialRoute(url) {
  let parts;
  try { parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent); }
  catch { return null; }
  const [partnerSlug, second, third] = parts;
  const root = partnerSlug?.toLowerCase();
  const params = url.searchParams;
  if (!root || reserved.has(root) || !slug.test(root)) return null;
  if (['c', 'seguimiento', 'review', 'reservation'].includes(root)) {
    const kind = { c: 'coupon', seguimiento: 'tracking', review: 'review', reservation: 'reservation' }[root];
    return { kind, key: second, sensitive: true, ...(kind === 'reservation' && { token: params.get('token') }) };
  }
  if (parts.length === 1 && legacyGames.has(root))
    return { kind: 'game', partnerSlug: 'mycrushpizza', key: legacyGames.get(root) };
  if (parts.length > 3 || (second && !slug.test(second)) || (third && !slug.test(third))) return null;
  const section = second?.toLowerCase();
  if (section === 'games' && third) return { kind: 'game', partnerSlug, key: third };
  if (third && third.toLowerCase() !== 'menu') return null;
  const storeSlug = !third && ['coupons', 'order'].includes(section) ? undefined : second;
  const base = { partnerSlug, storeSlug };
  if (params.has('coupon')) return { ...base, kind: 'coupon', key: params.get('coupon'), sensitive: true };
  if (['payment', 'session_id', 'token', 'attemptKey'].some(key => params.has(key)))
    return { ...base, kind: 'shop', sensitive: true };
  const item = storeSlug && linkedItem(params);
  if (item) return { ...base, ...item };
  return { ...base, kind: third ? 'menu' : section === 'coupons' ? 'gallery' : section === 'order' ? 'order' : 'shop' };
}

function fallback(route, partner, store) {
  const page = buildCommercialSeo({ ...route, partner, store, sensitive: true, kind: route.field ? 'shop' : route.kind });
  // A transient API outage must not remove a public shop from search results.
  if (!route.sensitive) page.robots = undefined;
  return page;
}

async function resolveCommercial(route, apiOrigin, fetcher = fetch) {
  const { kind, partnerSlug, storeSlug, key, field } = route;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  const api = async (path, body) => {
    const response = await fetcher(apiOrigin.replace(/\/+$/, '') + path, {
      signal: controller.signal, redirect: 'error', cache: 'no-store', credentials: 'omit',
      referrerPolicy: 'no-referrer', headers: { accept: 'application/json', ...(body && { 'content-type': 'application/json' }) },
      ...(body && { method: 'POST', body: JSON.stringify(body) }),
    });
    if (response.status >= 500) throw new Error('preview_unavailable');
    return response.ok ? response.json() : null;
  };
  let partner, store;
  try {
    if (['tracking', 'review', 'reservation', 'coupon', 'game'].includes(kind)) {
      const result = await api('/api/commercial-preview', { kind, key, partnerSlug, storeSlug, token: route.token });
      if (result?.partner?.slug && (!partnerSlug || partnerSlug === result.partner.slug))
        return buildCommercialSeo({ ...route, partner: result.partner, item: result,
          publicPath: kind === 'game' ? `/${encodeURIComponent(partnerSlug)}/games/${encodeURIComponent(key)}` : undefined });
      if (!partnerSlug) return fallback(route);
    }

    const business = encodeURIComponent(partnerSlug);
    const branch = `/stores/${business}/${encodeURIComponent(storeSlug)}`;
    const [identity, location] = await Promise.all([
      api('/partners/' + business), storeSlug ? api(branch) : null,
    ]);
    if (!identity || identity.slug?.toLowerCase() !== partnerSlug.toLowerCase())
      return { ...fallback(route), robots: 'noindex, nofollow' };
    partner = identity;
    if (storeSlug) {
      if (!location || location.slug?.toLowerCase() !== storeSlug.toLowerCase() ||
          Number(location.partnerId) !== Number(partner.id)) return buildCommercialSeo({ partner, sensitive: true });
      store = location;
    }
    const base = { partner, store, sensitive: route.sensitive };
    const path = '/' + [partner.slug, store?.slug].filter(Boolean).map(encodeURIComponent).join('/');
    if (!field) return buildCommercialSeo({ ...base, kind,
      publicPath: kind === 'menu' ? path + '/menu' : kind === 'order' ? path + '/order' : undefined });
    let item;
    if (kind === 'incentive') {
      const result = await api(`/api/incentives/active/one?partnerId=${partner.id}&storeId=${store.id}`);
      if (result?.active?.partnerId === partner.id && String(result.active.id) === key) item = result.active;
    } else {
      const data = await api(branch + '/menu');
      if (data?.store?.id === store.id && data.store.partnerId === partner.id) {
        item = kind === 'promo' ? data.promos?.find(p => String(p.id) === key) :
          data.menu?.find(p => String(p.pizzaId) === key && p.available !== false);
      }
    }
    return item ? buildCommercialSeo({ ...base, kind, item, publicPath: `${path}?${field}=${key}` }) :
      buildCommercialSeo(base);
  } catch {
    // Degraded previews must not poison shared caches or expose the request URL.
    return fallback(route, partner, store);
  } finally { clearTimeout(timeout); }
}

async function resolvePublic(url, apiOrigin) {
  if (url.pathname === '/') return {
    title: 'Volta Pizza — El motor para vender pizzas por Internet',
    description: 'Motor de venta online para pizzerías. Pedidos directos, promociones y datos de clientes para impulsar la compra directa y la repetición.',
    canonicalUrl: ORIGIN,
  };
  const route = commercialRoute(url);
  return route ? resolveCommercial(route, apiOrigin) : null;
}

module.exports = { commercialRoute, resolveCommercial, resolvePublic, fallback };
