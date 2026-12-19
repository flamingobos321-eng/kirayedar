const path = require('node:path');

function resolveStaticPath(root, urlPath) {
  try {
    const decoded = decodeURIComponent(urlPath);
    if (decoded.includes('\0') || decoded.includes('\\')) return null;
    const candidate = path.resolve(root, '.' + (decoded.startsWith('/') ? decoded : '/' + decoded));
    const relative = path.relative(root, candidate);
    if (relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) return null;
    return candidate;
  } catch { return null; }
}

module.exports = { resolveStaticPath };
