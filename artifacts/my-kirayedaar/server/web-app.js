const fs = require('node:fs');
const path = require('node:path');
const { resolveStaticPath } = require('./safe-path');

const appRoutes = [
  '/sign-in', '/sign-up', '/manage', '/tenant', '/tenants', '/plans', '/admin',
];
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript',
  '.css': 'text/css', '.json': 'application/json', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.ttf': 'font/ttf',
  '.woff': 'font/woff', '.woff2': 'font/woff2',
};

// Only app routes and exported public assets reach the web build. In particular,
// never turn /api/*, arbitrary filenames, or the customer homepage into an SPA.
function serveWebApp(req, res, pathname, staticRoot) {
  const isRoute = appRoutes.some(p => pathname === p || pathname.startsWith(`${p}/`));
  const isAsset = pathname.startsWith('/_expo/') || pathname.startsWith('/assets/') ||
    pathname === '/favicon.ico';
  if (!isRoute && !isAsset) return false;
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    res.end();
    return true;
  }
  const root = path.join(staticRoot, 'web');
  const candidate = resolveStaticPath(root, isRoute ? '/index.html' : pathname);
  if (!candidate) {
    res.writeHead(403);
    res.end('Forbidden');
    return true;
  }
  let file;
  try {
    file = fs.realpathSync(candidate);
    if (!file.startsWith(`${root}${path.sep}`) || !fs.statSync(file).isFile()) {
      res.writeHead(403);
      res.end('Forbidden');
      return true;
    }
  } catch (error) {
    if (!['ENOENT', 'ENOTDIR'].includes(error.code)) throw error;
    res.writeHead(isRoute ? 503 : 404, {
      'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store',
    });
    res.end(isRoute ? 'App build is not available. Please retry after the release is published.' : 'Not Found');
    return true;
  }
  res.writeHead(200, {
    'Content-Type': types[path.extname(file)] || 'application/octet-stream',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  if (req.method === 'HEAD') res.end();
  else res.end(fs.readFileSync(file));
  return true;
}

module.exports = { serveWebApp };
