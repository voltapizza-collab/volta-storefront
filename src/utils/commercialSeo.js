// Shared by the Node server, edge middleware and client-side navigation.
const ORIGIN = 'https://voltapizza.com';
const text = value => String(value ?? '').replace(/\s+/g, ' ').trim();
const fold = value => text(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const slugTitle = slug => text(slug).replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
const neutral = ORIGIN + '/store-icon.png';

function publicImage(value) {
  try {
    const raw = text(value);
    if (!/^(https:\/\/|\/[^/])/i.test(raw)) return '';
    const url = new URL(raw, ORIGIN);
    if (url.protocol !== 'https:' || url.username || url.password || /\.(?:svg|pdf)$/i.test(url.pathname)) return '';
    url.hash = '';
    return url.href;
  } catch { return ''; }
}

function picture(source, size) {
  const [width, height] = size;
  if (!/^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/v\d+\//.test(source))
    return source === neutral ? { url: source, width: 600, height: 600, type: 'image/png' } : { url: source };
  const transform = `c_pad,w_${width},h_${height},b_white,f_jpg,q_85`;
  const url = source.replace('/upload/', `/upload/${transform}/`).replace(/\.(png|webp|jpeg|gif|avif)$/i, '.jpg');
  return { url, width, height, type: 'image/jpeg' };
}

function couponCopy(name, benefit, currency) {
  const money = value => {
    try {
      return new Intl.NumberFormat('es-ES', { style: 'currency', currency,
        minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(value).replace(/\s/g, ' ');
    } catch { return ''; }
  };
  if (!benefit) return ['Cupón', `Consulta las condiciones y la disponibilidad de tu cupón en ${name}.`];
  const { type, value, minimum, cap } = benefit;
  const discount = type === 'amount' ? money(value) : type === 'percent' ? `${value} %` :
    type === 'range' ? `${benefit.from}–${benefit.to} %` : '';
  if (type === 'claim') return ['Delivery gratis', `Solicita tu cupón de envío gratuito por SMS en ${name}. Consulta las condiciones de la campaña.`];
  const label = type === 'delivery' ? 'Delivery gratis' : type === 'surprise' ? 'Cupón sorpresa' :
    discount ? `Cupón de ${discount} de descuento` : 'Cupón';
  const details = [type === 'delivery' ? `Usa tu cupón de envío gratuito en ${name}.` :
    `Utiliza tu cupón en productos compatibles de ${name}.`];
  if (minimum > 0 && money(minimum)) details.push(`Mínimo de ${money(minimum)} en productos sin oferta.`);
  if (cap > 0 && money(cap)) details.push(`Descuento máximo de ${money(cap)}.`);
  return [label, details.join(' ')];
}

function resourceCopy(kind, name, item, partner) {
  switch (kind) {
    case 'coupon': return couponCopy(name, item.benefit, partner.currency);
    case 'gallery': return ['Cupones y ofertas', `Descubre los cupones disponibles en ${name} y consulta sus condiciones.`];
    case 'order': return ['Haz tu pedido', `Elige tu tienda y haz tu pedido directamente en ${name}.`];
    case 'menu': return ['Carta digital', `Consulta la carta de ${name} y haz tu pedido directamente en la tienda.`];
    case 'tracking': return ['Seguimiento de pedido', `Consulta tu pedido en ${name}.`];
    case 'review': return ['Valora tu pedido', `Comparte tu experiencia con ${name}.`];
    case 'reservation': return ['Tu reserva', `Gestiona tu reserva en ${name}.`];
    case 'game': return [text(item.name) || 'Juego', `Participa en el juego de ${name} y consulta las condiciones.`];
    case 'product': return [text(item.name), `Descubre este producto y haz tu pedido directamente en ${name}.`];
    case 'promo': return [text(item.title), text(item.description) || `Consulta la promoción y sus condiciones en ${name}.`];
    case 'incentive': return [text(item.name) || 'Regalo', `Consulta cómo conseguir ${text(item.rewardPizza?.name) || 'tu regalo'} en ${name}.`];
    default: return ['Tienda oficial', text(partner.description) || `Haz tu pedido directamente en ${name}. Consulta la carta de su tienda oficial en Volta Pizza.`];
  }
}

function buildCommercialSeo({ partner = {}, store, partnerSlug, storeSlug, kind = 'shop', item = {}, publicPath, sensitive = false }) {
  const slug = text(partner.slug || partnerSlug);
  const branch = text(store?.slug || storeSlug);
  const name = text(partner.name || partner.partnerName) || slugTitle(slug) || 'Tu pizzería';
  const city = text(store?.city);
  const cities = new Set((partner.stores || []).filter(s => s.active !== false).map(s => text(s.city)).filter(Boolean));
  const locality = store ? city : cities.size === 1 ? [...cities][0] : '';
  const label = text(store?.storeName || store?.name);
  let display = name;
  if (label && fold(label) !== fold(city) && fold(label) !== fold(name))
    display = fold(label).startsWith(fold(name)) ? label : `${name} - ${label}`;
  if (locality && !fold(display).includes(fold(locality))) display += ` en ${locality}`;
  const shop = ORIGIN + '/' + [slug, branch].filter(Boolean).map(encodeURIComponent).join('/');
  const [subtitle, description] = resourceCopy(kind, display, item, partner);
  const heading = ['shop', 'menu'].includes(kind) ? display : name;
  const title = kind === 'shop' && !store && display !== name ? `${name} | Tienda oficial en ${locality}` :
    `${heading} | ${subtitle || 'Tienda oficial'}`;
  const logo = publicImage(partner.brandLogoUrl) || publicImage(partner.brandLogoOriginalUrl) || neutral;
  const photo = kind === 'product' && publicImage(item.image);
  const image = picture(photo || logo, photo ? [1200, 630] : [600, 600]);
  const canonicalUrl = sensitive ? '' : kind === 'gallery' ? shop + '/coupons' : shop;
  return {
    commercial: true, sensitive, title, htmlTitle: kind === 'shop' ? title + (title.endsWith('Tienda oficial') ? ' en Volta Pizza' : ' · Volta Pizza') : title,
    description: description.slice(0, 320), siteName: name,
    canonicalUrl, socialUrl: sensitive ? '' : publicPath ? ORIGIN + publicPath : canonicalUrl,
    robots: sensitive ? 'noindex, nofollow, noarchive' : undefined,
    icon: picture(logo, [192, 192]).url,
    theme: /^#[0-9a-f]{6}$/i.test(partner.brandPrimary) ? partner.brandPrimary : '#ffffff',
    image: image.url, width: image.width, height: image.height, mime: image.type,
    alt: photo ? `${item.name} · ${name}` : logo === neutral ? name : `Logotipo de ${name}`,
    structuredData: sensitive || kind !== 'shop' ? undefined : {
      '@context': 'https://schema.org', '@type': 'Restaurant', name: display, url: shop,
      description, servesCuisine: 'Pizza', brand: { '@type': 'Brand', name },
      ...(logo !== neutral && { image: image.url, logo }),
      ...(store && { telephone: text(store.tlf) || undefined, address: {
        '@type': 'PostalAddress', streetAddress: text(store.address) || undefined,
        addressLocality: city || undefined, addressCountry: text(partner.country) || undefined,
        name: label || undefined,
      } }),
      potentialAction: { '@type': 'OrderAction', target: shop, name: `Pide pizza en ${display}` },
    },
  };
}

module.exports = { ORIGIN, buildCommercialSeo, text };
