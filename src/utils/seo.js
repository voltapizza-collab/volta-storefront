import { useEffect, useLayoutEffect, useRef } from 'react';
import { baseURL } from '../apiBaseUrl';
import { buildCommercialSeo, ORIGIN } from './commercialSeo';
import { commercialRoute, fallback, resolveCommercial } from './commercialRoutes';
import { publicHead, schemaId } from './publicHead';

export const buildPartnerSeo = options => buildCommercialSeo(options || {});
export const buildStorefrontSeo = (options = {}) =>
  buildCommercialSeo({ ...options, partner: options.partner || options.store?.partner });

function syncElement(tag, attribute, key, field, value) {
  const selector = `${tag}[${attribute}="${key}"]`;
  let element = document.head.querySelector(selector);
  if (!value) {
    element?.remove();
    return;
  }
  if (!element) {
    element = document.createElement(tag);
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  if (element.getAttribute(field) !== String(value)) element.setAttribute(field, value);
}

export function applyPublicSeo(seo = {}) {
  if (typeof document === 'undefined') return;
  const { title, meta, links } = publicHead(seo);
  document.title = title;
  for (const [key, value] of Object.entries(meta))
    syncElement('meta', key.startsWith('og:') ? 'property' : 'name', key, 'content', value);
  document.head.querySelectorAll('link[rel="alternate icon"],link[rel="icon"][type]').forEach(node => node.remove());
  for (const [key, value] of Object.entries(links)) syncElement('link', 'rel', key, 'href', value);
  let schema = document.getElementById(schemaId);
  if (!seo.structuredData) {
    schema?.remove();
    return;
  }
  if (!schema) {
    schema = document.createElement('script');
    schema.id = schemaId;
    schema.type = 'application/ld+json';
    document.head.appendChild(schema);
  }
  schema.textContent = JSON.stringify(seo.structuredData);
}

// Leave the initial response intact, including sensitive previews. On navigation
// clear previous branding before paint and ignore late responses from old routes.
export function useCommercialSeo({ pathname, search }) {
  const initial = useRef(document.head.querySelector('title[data-commercial]') ? pathname + search : null);
  const wasCommercial = useRef(false);
  useLayoutEffect(() => {
    const route = commercialRoute(new URL(pathname + search, ORIGIN));
    if (initial.current === pathname + search) {
      wasCommercial.current = true;
      return;
    }
    initial.current = null;
    if (!route) {
      if (wasCommercial.current) applyPublicSeo({ title: 'Volta Pizza' });
      wasCommercial.current = false;
      return;
    }
    wasCommercial.current = true;
    applyPublicSeo(fallback(route));
    let active = true;
    resolveCommercial(route, baseURL).then(seo => { if (active) applyPublicSeo(seo); });
    return () => { active = false; };
  }, [pathname, search]);
}

export const usePublicSeo = seo => {
  useEffect(() => { applyPublicSeo(seo); }, [seo]);
};
