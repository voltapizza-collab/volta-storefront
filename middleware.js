import routes from './src/utils/commercialRoutes';
import head from './src/utils/publicHead';

export const config = {
  matcher: "/((?!static/|favicon.ico|favicon.png|favicon.svg|manifest.json|robots.txt|asset-manifest.json).*)",
};

export default async function middleware(request) {
  if (!['GET', 'HEAD'].includes(request.method)) return;
  const url = new URL(request.url);
  if (url.pathname === '/index.html') return;
  const apiOrigin = process.env.VOLTA_API_URL || process.env.REACT_APP_API_URL || 'https://api.voltapizza.com';
  const seo = await routes.resolvePublic(url, apiOrigin);
  if (!seo) return;
  const index = await fetch(new URL('/index.html', url));
  if (!index.ok) return;
  const headers = new Headers(index.headers);
  for (const key of ['content-length', 'content-encoding', 'etag', 'last-modified', 'expires']) headers.delete(key);
  for (const [key, value] of Object.entries(head.seoHeaders(seo, url))) headers.set(key, value);
  return new Response(request.method === 'HEAD' ? null : head.injectSeo(await index.text(), seo), { headers });
}
