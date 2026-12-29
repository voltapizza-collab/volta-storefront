const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { commercialRoute, resolveCommercial } = require('../src/utils/commercialRoutes');
const { injectSeo, seoHeaders, publicHead } = require('../src/utils/publicHead');
const { buildCommercialSeo, ORIGIN } = require('../src/utils/commercialSeo');
const html = fs.readFileSync(require.resolve('../public/index.html'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
const logo = 'https://res.cloudinary.com/test/image/upload/v7/brand.png';
const alfa = { id: 1, name: 'Alfa', slug: 'alfa', currency: 'EUR', brandLogoUrl: logo, brandPrimary: '#ff0011' };
const beta = { id: 2, name: 'Beta', slug: 'beta', description: 'Pizzas al horno.' };
const store = { id: 4, partnerId: 1, slug: 'centro', storeName: 'Centro', city: 'Vigo' };
const records = {
  '/partners/alfa': alfa, '/partners/beta': beta,
  '/stores/alfa/centro': store, '/stores/beta/centro': { ...store, id: 5, partnerId: 2 },
  '/stores/alfa/centro/menu': { store, menu: [
    { pizzaId: 7, name: 'Donuts Mix', image: 'https://res.cloudinary.com/test/image/upload/v1/food.webp' },
    { pizzaId: 8, name: 'Pizza' },
  ], promos: [{ id: 6, title: 'Dúo', description: 'Dos medianas' }] },
  '/api/incentives/active/one?partnerId=1&storeId=4': { active: { id: 3, name: 'Regalo', partnerId: 1 } },
};
function mock(data = records) {
  return async (url, options) => {
    const path = url.replace(ORIGIN, '');
    const result = path === '/api/commercial-preview' ?
      { partner: alfa, name: 'Juego', benefit: { type: 'amount', value: 5, minimum: 10 } } : data[path];
    return { ok: !!result, json: async () => result };
  };
}
const resolve = (path, fetcher = mock()) => resolveCommercial(commercialRoute(new URL(path, ORIGIN)), ORIGIN, fetcher);

test('initial HTML contains one sanitized set of shop tags, icons, canonical and Restaurant', async () => {
  const page = await resolve('/alfa/centro?utm_source=abc');
  const output = injectSeo(html, page);
  assert.match(output, /Alfa - Centro en Vigo \| Tienda oficial en Volta Pizza/);
  assert.match(output, /"og:site_name" content="Alfa"/);
  assert.match(output, /"application-name" content="Alfa"/);
  assert.match(output, /"twitter:card" content="summary"/);
  assert.match(output, /"og:image:width" content="600"/);
  assert.match(output, /"theme-color" content="#ff0011"/);
  assert.match(output, /"@type":"Restaurant"/);
  assert.equal(page.canonicalUrl, ORIGIN + '/alfa/centro');
  for (const match of [/<title/g, /name="description"/g, /rel="canonical"/g, /rel="icon"/g, /"og:title"/g])
    assert.equal(output.match(match).length, 1);
  assert.doesNotMatch(output, /favicon|manifest.json|utm_source|logo192/);
});

test('public URLs match the existing router, while the office and library remain separate', async () => {
  for (const path of ['/admin/stores', '/Backoffice', '/pos', '/recursos', '/onboarding/token', '/static/js/a.js'])
    assert.equal(commercialRoute(new URL(path, ORIGIN)), null);
  for (const [path, title] of [['/alfa/centro/menu', 'Carta digital'], ['/alfa/order', 'Haz tu pedido'],
    ['/alfa/coupons', 'Cupones y ofertas'], ['/alfa/games/perfect-timing', 'Juego']]) {
    const page = await resolve(path);
    assert.ok(page.title.startsWith('Alfa') && page.title.includes(title));
    assert.equal(page.socialUrl, ORIGIN + path);
  }
  assert.equal((await resolve('/alfa/centro/menu')).canonicalUrl, ORIGIN + '/alfa/centro');
  assert.equal(commercialRoute(new URL('/jugar', ORIGIN)).key, 'winning-number');
});

test('parallel branches with the same slug keep separate identities and fallback images', async () => {
  const pages = await Promise.all(Array.from({ length: 30 }, (_, i) => resolve(i % 2 ? '/alfa/centro' : '/beta/centro')));
  for (const [i, page] of pages.entries()) {
    assert.equal(page.siteName, i % 2 ? 'Alfa' : 'Beta');
    assert.equal(page.image.includes('brand.jpg'), !!(i % 2));
    if (!(i % 2)) {
      assert.equal(page.image, ORIGIN + '/store-icon.png');
      assert.equal(page.description, beta.description);
      assert.doesNotMatch(JSON.stringify(page), /Alfa|cloudinary/);
    }
  }
  const mismatch = await resolve('/alfa/centro', mock({ ...records, '/stores/alfa/centro': { ...store, partnerId: 2 } }));
  assert.doesNotMatch(mismatch.title, /Centro/);
});

test('private links never echo capabilities or emit identifiers, schema or cacheable headers', async () => {
  for (const path of ['/c/SECRET', '/alfa/centro?coupon=SECRET', '/review/SECRET', '/seguimiento/SECRET?chat=1',
    '/reservation/7/cancel?token=SECRET', '/alfa/centro?session_id=SECRET']) {
    const page = await resolve(path);
    const output = injectSeo(html, page);
    const headers = seoHeaders(page, new URL(path, ORIGIN));
    assert.equal(headers['cache-control'], 'private, no-store');
    assert.equal(headers['referrer-policy'], 'no-referrer');
    assert.match(headers['x-robots-tag'], /noindex/);
    assert.doesNotMatch(output, /SECRET|canonical|og:url|ld\+json/);
    assert.match(output, /"og:site_name" content="Alfa"/);
  }
});

test('coupon previews are scoped and show amount, minimum, delivery or campaign without a redemption', async () => {
  const page = await resolve('/c/SECRET');
  assert.equal(page.title, 'Alfa | Cupón de 5 € de descuento');
  assert.match(page.description, /10 €/);
  assert.equal((await resolve('/beta/centro?coupon=SECRET')).siteName, 'Beta');
  for (const [type, term] of [['delivery', 'envío gratuito'], ['claim', 'SMS'], ['percent', '15 %'], ['surprise', 'sorpresa']]) {
    const result = buildCommercialSeo({ partner: alfa, kind: 'coupon', sensitive: true, item: { benefit: { type, value: 15 } } });
    assert.ok((result.title + result.description).includes(term));
  }
});

test('catalog items must be visible at this store, with a product photo or the shop logo', async () => {
  const url = '/alfa/centro?productId=7';
  const page = await resolve(url + '&utm_source=abc');
  assert.match(page.title, /Donuts Mix/);
  assert.match(page.image, /w_1200,h_630.*food.jpg/);
  assert.match(page.icon, /brand.jpg/);
  assert.equal(publicHead(page).meta['twitter:card'], 'summary_large_image');
  assert.equal(page.socialUrl, ORIGIN + url);
  assert.equal(page.canonicalUrl, ORIGIN + '/alfa/centro');
  assert.match((await resolve('/alfa/centro?productId=8')).image, /brand.jpg/);
  assert.match((await resolve('/alfa/centro?promoId=6')).title, /Dúo/);
  assert.match((await resolve('/alfa/centro?incentiveId=3')).title, /Regalo/);
  assert.match((await resolve('/alfa/centro?promoId=7')).title, /Tienda oficial/);
  assert.match((await resolve('/beta/centro?productId=7')).title, /Beta.*Tienda oficial/);
});

test('HTML and JSON-LD escape business input and ignore non-public image schemes', () => {
  const page = buildCommercialSeo({ partner: { ...alfa, name: 'A & "</script><b>$&', brandLogoUrl: 'javascript:bad' } });
  const result = injectSeo(html, page);
  assert.match(result, /&lt;\/script&gt;&lt;b&gt;\$&amp;/);
  assert.doesNotMatch(result, /javascript:bad|<\/script><b>/);
  assert.equal(JSON.parse(result.match(/application\/ld\+json">(.+?)<\/script>/)[1]).name, page.siteName);
});

test('an API failure cannot reveal credentials, retain a shop or cache an error', async () => {
  const page = await resolve('/c/PRIVATE', async () => { throw Error('unavailable'); });
  assert.equal(page.siteName, 'Tu pizzería');
  assert.doesNotMatch(JSON.stringify(page), /PRIVATE|Alfa|Beta/);
  assert.equal(seoHeaders(page, new URL('/c/PRIVATE', ORIGIN))['cache-control'], 'private, no-store');
});

test('temporary errors on public shops bypass caches without issuing noindex', async () => {
  const page = await resolve('/alfa', async () => ({ status: 503, ok: false }));
  assert.equal(page.robots, undefined);
  assert.match(page.title, /^Alfa/);
  assert.equal(seoHeaders(page, new URL('/alfa', ORIGIN))['cache-control'], 'private, no-store');
});
