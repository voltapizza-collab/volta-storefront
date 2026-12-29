import { act, renderHook, waitFor } from '@testing-library/react';
import {
  useCommercialSeo,
  applyPublicSeo,
  buildPartnerSeo,
  buildStorefrontSeo,
} from "./seo";

describe("public storefront SEO", () => {
  test("uses the partner name for partner pages", () => {
    const seo = buildPartnerSeo({
      partner: { name: "MyCrushPizza", slug: "mycrushpizza" },
      partnerSlug: "mycrushpizza",
    });

    expect(seo.title).toBe("MyCrushPizza | Tienda oficial");
    expect(seo.title).not.toContain("Volta Pizza");
  });

  test("adds the partner city when there is one active city", () => {
    const seo = buildPartnerSeo({
      partner: {
        name: "MyCrushPizza",
        slug: "mycrushpizza",
        stores: [{ storeName: "Plaza Diario", slug: "plaza-diario", city: "Ourense", active: true }],
      },
      partnerSlug: "mycrushpizza",
    });

    expect(seo.title).toBe("MyCrushPizza | Tienda oficial en Ourense");
    expect(seo.description).toContain("MyCrushPizza en Ourense");
  });

  test("uses the partner and city for city-named store pages", () => {
    const seo = buildStorefrontSeo({
      partner: { name: "MyCrushPizza", slug: "mycrushpizza", country: "ES" },
      store: {
        storeName: "Ourense",
        slug: "ourense",
        city: "Ourense",
        address: "Rua Example 1",
        deliveryEnabled: true,
        pickupEnabled: true,
      },
      partnerSlug: "mycrushpizza",
      storeSlug: "ourense",
    });

    expect(seo.title).toBe("MyCrushPizza en Ourense | Tienda oficial");
    expect(seo.description).toContain("MyCrushPizza en Ourense");
    expect(seo.title).not.toContain("Volta Pizza");
  });

  test("applies title and social metadata to the document head", () => {
    applyPublicSeo({
      title: "Micro Pizza | Tienda oficial",
      description: "Carta online de Micro Pizza.",
      canonicalUrl: "https://voltapizza.com/micro-pizza",
    });

    expect(document.title).toBe("Micro Pizza | Tienda oficial");
    expect(document.querySelector('meta[property="og:title"]').content).toBe(
      "Micro Pizza | Tienda oficial"
    );
    expect(document.querySelector('link[rel="canonical"]').href).toBe(
      "https://voltapizza.com/micro-pizza"
    );
  });
});

test('navigation clears private and previous business tags before applying the next identity', () => {
  const logo = 'https://cdn.example.com/alfa.png';
  applyPublicSeo(buildPartnerSeo({ partner: { slug: 'alfa', name: 'Alfa', brandLogoUrl: logo } }));
  expect(document.head.querySelector('meta[property="og:image"]').content).toBe(logo);
  expect(document.head.querySelector('link[rel="icon"]').href).toBe(logo);
  applyPublicSeo({ title: 'Beta | Seguimiento', siteName: 'Beta', commercial: true,
    sensitive: true, robots: 'noindex, nofollow', icon: 'https://cdn.example.com/beta.png' });
  expect(document.head.querySelector('meta[property="og:image"]')).toBeNull();
  expect(document.head.querySelector('meta[name="twitter:image"]')).toBeNull();
  expect(document.head.querySelector('link[rel="canonical"]')).toBeNull();
  expect(document.head.querySelector('script[type="application/ld+json"]')).toBeNull();
  expect(document.head.querySelector('meta[name="referrer"]').content).toBe('no-referrer');
  expect(document.head.innerHTML).not.toContain('alfa.png');
  applyPublicSeo(buildPartnerSeo({ partner: { slug: 'luna', name: 'Luna' } }));
  expect(document.head.querySelector('meta[name="referrer"]')).toBeNull();
  expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
  expect(document.head.querySelector('meta[property="og:site_name"]').content).toBe('Luna');
  expect(document.title).toBe('Luna | Tienda oficial en Volta Pizza');
});

test('the initial head survives hydration and a late previous response cannot replace the next shop', async () => {
  const savedFetch = global.fetch;
  let finishOld;
  const response = slug => ({ ok: true, json: async () => ({ name: slug.toUpperCase(), slug }) });
  global.fetch = jest.fn(url => url.endsWith('/old')
    ? new Promise(resolve => { finishOld = () => resolve(response('old')); })
    : Promise.resolve(response('new')));
  document.title = 'Primera | Cupón';
  document.head.querySelector('title').setAttribute('data-commercial', 'true');
  try {
    const { rerender, unmount } = renderHook(pathname => useCommercialSeo({ pathname, search: '' }),
      { initialProps: '/c/SECRET' });
    expect(global.fetch).not.toHaveBeenCalled();
    expect(document.title).toBe('Primera | Cupón');
    rerender('/old');
    rerender('/new');
    await waitFor(() => expect(document.title).toMatch(/^NEW /));
    await act(async () => { finishOld(); });
    expect(document.title).toMatch(/^NEW /);
    expect(document.head.querySelector('meta[property="og:site_name"]').content).toBe('NEW');
    unmount();
  } finally {
    global.fetch = savedFetch;
    document.head.querySelector('title').removeAttribute('data-commercial');
  }
});
