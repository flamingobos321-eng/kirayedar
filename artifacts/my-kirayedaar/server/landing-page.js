const fs = require('node:fs');
const path = require('node:path');

const templatePath = path.join(__dirname, 'templates', 'landing-page.html');
const appName = require('../app.json').expo.name;

function escapeHtml(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function toScriptString(value) {
  return JSON.stringify(value).replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e').replaceAll('&', '\\u0026');
}

function serveLandingPage(req, res, basePath = '', template = fs.readFileSync(templatePath, 'utf8')) {
  const protocol = req.headers['x-forwarded-proto'] === 'http' ? 'http' : 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  let origin;
  try {
    origin = new URL(`${protocol}://${host}`);
    if (!host || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) throw new Error();
  } catch {
    res.writeHead(400);
    res.end('Invalid host');
    return;
  }
  const deepLink = `exps://${origin.host}${basePath.replace(/\/+$/, '')}`;
  const html = template
    .replace(/BASE_URL_PLACEHOLDER/g, origin.origin)
    .replace(/EXPS_URL_ATTRIBUTE_PLACEHOLDER/g, escapeHtml(deepLink))
    .replace(/EXPS_URL_JSON_PLACEHOLDER/g, toScriptString(deepLink))
    .replace(/APP_NAME_PLACEHOLDER/g, escapeHtml(appName));
  res.writeHead(200, {
    'content-type': 'text/html; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-cache',
  });
  res.end(html);
}

// Only browser document requests are intercepted. Expo Go, Metro bundles,
// manifests, status probes and development tools keep their original handlers.
function isLandingPageRequest(req, basePath = '') {
  const pathname = new URL(req.url || '/', 'http://localhost').pathname;
  const root = basePath.replace(/\/+$/, '');
  return (req.method === 'GET' || req.method === 'HEAD')
    && (pathname === (root || '/') || pathname === `${root}/`)
    && !req.headers['expo-platform']
    && !req.headers['expo-protocol-version']
    && /text\/html/i.test(req.headers.accept || '');
}

module.exports = { serveLandingPage, isLandingPageRequest };
