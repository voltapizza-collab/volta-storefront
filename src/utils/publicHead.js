const { text } = require('./commercialSeo');
const schemaId = 'volta-public-business-schema';

function publicHead(seo) {
  const title = text(seo.title) || 'Pide pizza online';
  const site = text(seo.siteName) || 'Volta Pizza';
  const image = text(seo.image);
  const meta = {
    description: seo.description, 'application-name': site, robots: seo.robots,
    referrer: seo.sensitive ? 'no-referrer' : undefined,
    'theme-color': seo.theme || '#3b008b',
    'og:title': title, 'og:description': seo.description,
    'og:url': seo.socialUrl ?? seo.canonicalUrl, 'og:type': 'website', 'og:site_name': site,
    'og:image': image, 'og:image:secure_url': image.startsWith('https://') ? image : undefined,
    'og:image:alt': seo.alt, 'og:image:type': seo.mime,
    'og:image:width': seo.width, 'og:image:height': seo.height,
    'twitter:card': image && (!seo.width || seo.width > seo.height) ? 'summary_large_image' : 'summary',
    'twitter:title': title, 'twitter:description': seo.description,
    'twitter:image': image, 'twitter:image:alt': seo.alt,
  };
  return { title: seo.htmlTitle || title, meta, links: {
    canonical: seo.canonicalUrl, icon: seo.icon || '/favicon.png?v=volta-2p-20260906',
    'apple-touch-icon': seo.icon || '/logo192.png?v=volta-2p-20260906',
    manifest: seo.commercial ? undefined : '/manifest.json',
  } };
}

const escape = value => text(value).replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function injectSeo(html, seo) {
  const { title, meta, links } = publicHead(seo);
  const tags = [
    '<!-- volta-public-seo -->',
    `<title${seo.commercial ? ' data-commercial="true"' : ''}>${escape(title)}</title>`,
    ...Object.entries(meta).filter(([, value]) => value).map(([key, value]) =>
      `<meta ${key.startsWith('og:') ? 'property' : 'name'}="${key}" content="${escape(value)}" />`),
    ...Object.entries(links).filter(([key, value]) => value && (seo.commercial || key === 'canonical'))
      .map(([key, value]) => `<link rel="${key}" href="${escape(value)}" />`),
  ];
  if (seo.structuredData) tags.push(`<script id="${schemaId}" type="application/ld+json">${JSON.stringify(seo.structuredData).replace(/</g, '\\u003c')}</script>`);
  let base = html.replace(/<meta\s+name="(?:description|theme-color)"[^>]*>|<link\s+rel="canonical"[^>]*>/gi, '');
  if (seo.commercial) base = base.replace(/<link\s+rel="(?:alternate icon|icon|apple-touch-icon|manifest)"[^>]*>/gi, '');
  return base.replace(/<title>.*?<\/title>/is, () => tags.join('\n'));
}

function seoHeaders(seo, url) {
  const privatePage = seo?.sensitive || Boolean(url.search);
  return {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': privatePage ? 'private, no-store' : seo?.commercial ? 'public, max-age=0, s-maxage=120' :
      seo ? 's-maxage=300, stale-while-revalidate=3600' : 'public, max-age=300',
    ...(seo && { 'x-volta-seo': 'public-business' }),
    ...(seo?.robots && { 'x-robots-tag': seo.robots }),
    ...(seo?.sensitive && { 'referrer-policy': 'no-referrer' }),
  };
}

module.exports = { publicHead, injectSeo, seoHeaders, schemaId };
