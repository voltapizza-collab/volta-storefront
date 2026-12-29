const fs = require("fs");
const http = require("http");
const path = require("path");
const { resourceResponse } = require("./scripts/resources-http.cjs");
const { serveResourceMedia } = require("./scripts/resource-media.cjs");

const PORT = Number(process.env.PORT || 3000);
const BUILD_DIR = path.join(__dirname, "build");
const INDEX_PATH = path.join(BUILD_DIR, "index.html");
const DEFAULT_API_ORIGIN = "https://api.voltapizza.com";
const { resolvePublic } = require("./src/utils/commercialRoutes");
const { injectSeo, seoHeaders } = require("./src/utils/publicHead");
const { text: cleanText } = require("./src/utils/commercialSeo");
const HOST_REDIRECTS = {
  "mycrushpizza.com": "https://voltapizza.com/mycrushpizza",
  "www.mycrushpizza.com": "https://voltapizza.com/mycrushpizza",
  "juego.mycrushpizza.com": "https://voltapizza.com/mycrushpizza/coupons",
};

const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".pdf": "application/pdf",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
};

const getApiOrigin = () =>
  cleanText(process.env.VOLTA_API_URL || process.env.REACT_APP_API_URL) || DEFAULT_API_ORIGIN;

const buildRequestUrl = (req) => {
  const host = cleanText(req.headers["x-forwarded-host"] || req.headers.host) || "voltapizza.com";
  const proto = cleanText(req.headers["x-forwarded-proto"]) || "https";
  return `${proto}://${host}${req.url || "/"}`;
};

const resolveSeo = async (url) => {
  if (/^\/recursos(?:\/|$)/i.test(url.pathname)) {
    const catalog = JSON.parse(fs.readFileSync(path.join(BUILD_DIR, "resources-manifest.json"), "utf8"));
    return resourceResponse(url.pathname, catalog);
  }
  return resolvePublic(url, getApiOrigin());
};

const send = (res, statusCode, body, headers = {}) => {
  res.writeHead(statusCode, headers);
  res.end(body);
};

const getStaticPath = (urlPathname) => {
  let decodedPath;
  try { decodedPath = decodeURIComponent(urlPathname); } catch { return null; }
  const normalizedPath = path.normalize(decodedPath).replace(/^(\.\.[/\\])+/, "");
  const fullPath = path.join(BUILD_DIR, normalizedPath);
  const relativePath = path.relative(BUILD_DIR, fullPath);

  if (relativePath.startsWith("..") || path.isAbsolute(relativePath)) return null;
  return fullPath;
};

const serveStaticFile = (req, res, filePath) => {
  const extension = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[extension] || "application/octet-stream";
  if (filePath.startsWith(path.join(BUILD_DIR, "resources") + path.sep) && [".pdf", ".mp4", ".webm"].includes(extension)) {
    serveResourceMedia(req, res, filePath, contentType);
    return;
  }
  const cacheControl = filePath.includes(`${path.sep}static${path.sep}`)
    ? "public, max-age=31536000, immutable"
    : "public, max-age=300";

  res.writeHead(200, {
    "content-type": contentType,
    "cache-control": cacheControl,
  });

  if (req.method === "HEAD") {
    res.end();
    return;
  }

  fs.createReadStream(filePath).pipe(res);
};

const serveIndex = async (req, res, url) => {
  if (!fs.existsSync(INDEX_PATH)) {
    send(res, 500, "Storefront build not found. Run npm run build before starting the server.", {
      "content-type": "text/plain; charset=utf-8",
    });
    return;
  }

  const baseHtml = fs.readFileSync(INDEX_PATH, "utf8");
  let seo = null;

  try {
    seo = await resolveSeo(url);
  } catch (error) {
    console.warn("[storefront-seo] Failed to resolve public SEO:", error?.message || error);
    if (/^\/recursos(?:\/|$)/i.test(new URL(buildRequestUrl(req)).pathname)) {
      send(res, 503, req.method === "HEAD" ? "" : "Recursos temporalmente no disponibles.", {
        "content-type": "text/plain; charset=utf-8", "x-robots-tag": "noindex", "cache-control": "no-store",
      });
      return;
    }
  }

  const html = seo ? injectSeo(baseHtml, seo) : baseHtml;
  send(res, seo?.statusCode || 200, req.method === "HEAD" ? "" : html, seoHeaders(seo, url));
};

const server = http.createServer(async (req, res) => {
  const host = cleanText(req.headers.host).split(":")[0].toLowerCase();
  const redirectTarget = HOST_REDIRECTS[host];

  if (redirectTarget) {
    const sourceUrl = new URL(buildRequestUrl(req));
    res.writeHead(301, {
      location: `${redirectTarget}${sourceUrl.search}${sourceUrl.hash}`,
    });
    res.end();
    return;
  }

  if (!["GET", "HEAD"].includes(req.method)) {
    send(res, 405, "Method Not Allowed", {
      allow: "GET, HEAD",
      "content-type": "text/plain; charset=utf-8",
    });
    return;
  }

  const requestUrl = new URL(buildRequestUrl(req));
  const staticPath = getStaticPath(requestUrl.pathname);

  if (staticPath && fs.existsSync(staticPath) && fs.statSync(staticPath).isFile()) {
    serveStaticFile(req, res, staticPath);
    return;
  }

  await serveIndex(req, res, requestUrl);
});

server.listen(PORT, () => {
  console.log(`Volta storefront running on port ${PORT}`);
});
