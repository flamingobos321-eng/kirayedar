const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { serveWebApp } = require('../server/web-app');
const { getBuildEnvironment } = require('./build-environment');
const { validateReleaseEnvironment } = require('./release-config');
const { spawnSync } = require('node:child_process');

function response() {
  return {
    status: null, headers: {}, body: undefined,
    writeHead(status, headers = {}) { this.status = status; this.headers = headers; },
    end(body) { this.body = body; },
  };
}

test('release browser and native exporters share the production API and Clerk proxy', () => {
  const env = {
    EXPO_PUBLIC_API_URL: 'https://release.synthetic.test',
    EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_live_synthetic_only',
    CLERK_PROXY_URL: '/api/__clerk',
    CLERK_SECRET_KEY: 'synthetic-server-secret',
    DATABASE_URL: 'synthetic-database-secret',
    EXPO_TOKEN: 'synthetic-build-token',
    APPLE_IAP_PRIVATE_KEY: 'synthetic-signing-secret',
  };
  const result = getBuildEnvironment(env, 'release.synthetic.test', 'test-repl');
  assert.equal(result.EXPO_PUBLIC_API_URL, env.EXPO_PUBLIC_API_URL);
  assert.equal(result.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY, env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY);
  assert.equal(result.EXPO_PUBLIC_CLERK_PROXY_URL, 'https://release.synthetic.test/api/__clerk');
  for (const name of ['CLERK_SECRET_KEY', 'DATABASE_URL', 'EXPO_TOKEN', 'APPLE_IAP_PRIVATE_KEY']) {
    assert.equal(result[name], undefined);
  }
  assert.equal(result.EXPO_NO_DOTENV, '1');
  for (const bad of ['https://preview.replit.dev/api/__clerk', '/api/other', '/api/__clerk?token=secret']) {
    assert.throws(() => getBuildEnvironment({ ...env, EXPO_PUBLIC_CLERK_PROXY_URL: bad }, 'release.synthetic.test'), /production backend/);
  }
  assert.throws(() => getBuildEnvironment(env, 'preview.replit.dev'), /production backend/);
});

test('managed Publish public key is forwarded without exporting managed server variables', () => {
  const base = {
    EXPO_PUBLIC_API_URL: 'https://release.synthetic.test',
    CLERK_PUBLISHABLE_KEY: 'pk_live_synthetic_managed_only',
    CLERK_SECRET_KEY: 'synthetic-private-value',
  };
  const result = getBuildEnvironment(base, 'release.synthetic.test', 'synthetic-repl');
  assert.equal(result.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY, base.CLERK_PUBLISHABLE_KEY);
  assert.equal(result.CLERK_PUBLISHABLE_KEY, undefined);
  assert.equal(result.CLERK_SECRET_KEY, undefined);
  assert.doesNotThrow(() => validateReleaseEnvironment(result, undefined, { force: true }));
  for (const override of [
    { CLERK_PUBLISHABLE_KEY: 'pk_test_synthetic_only' },
    { CLERK_PUBLISHABLE_KEY: '' },
    { EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_explicit_must_not_be_overridden' },
  ]) {
    assert.throws(() => validateReleaseEnvironment(
      getBuildEnvironment({ ...base, ...override }, 'release.synthetic.test'),
      undefined, { force: true },
    ), /production Clerk/);
  }
});

test('native post-install guard accepts managed live public keys but rejects test or missing keys', () => {
  const run = key => spawnSync(process.execPath, [path.join(__dirname, 'release-config.js')], {
    encoding: 'utf8',
    env: { EXPO_PUBLIC_API_URL: 'https://release.synthetic.test', CLERK_PUBLISHABLE_KEY: key },
  });
  assert.equal(run('pk_live_synthetic_managed_only').status, 0);
  for (const key of ['pk_test_synthetic_only', '']) {
    const result = run(key);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /production Clerk/);
  }
});

test('production serves app routes and assets without replacing the website or API', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kirayedar-web-release-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'web', '_expo'), { recursive: true });
  fs.writeFileSync(path.join(root, 'web', 'index.html'), '<html>App fixture</html>');
  fs.writeFileSync(path.join(root, 'web', '_expo', 'app.js'), 'app();');
  for (const route of ['/sign-in', '/sign-up', '/manage', '/manage/payments', '/tenant/123']) {
    const res = response();
    assert.equal(serveWebApp({ method: 'GET' }, res, route, root), true);
    assert.equal(res.status, 200);
    assert.equal(res.body.toString(), '<html>App fixture</html>');
    assert.equal(res.headers['Cache-Control'], 'no-store');
  }
  for (const route of ['/', '/api/account', '/ios/manifest.json', '/unknown', '/.env']) {
    assert.equal(serveWebApp({ method: 'GET' }, response(), route, root), false);
  }
  const asset = response();
  serveWebApp({ method: 'GET' }, asset, '/_expo/app.js', root);
  assert.equal(asset.status, 200);
  assert.equal(asset.headers['Content-Type'], 'application/javascript');
  const head = response();
  serveWebApp({ method: 'HEAD' }, head, '/sign-up', root);
  assert.equal(head.status, 200);
  assert.equal(head.body, undefined);
  const post = response();
  serveWebApp({ method: 'POST' }, post, '/sign-up', root);
  assert.equal(post.status, 405);
  const missing = response();
  serveWebApp({ method: 'GET' }, missing, '/_expo/missing.js', root);
  assert.equal(missing.status, 404);
  for (const route of ['/_expo/%2e%2e/%2e%2e/secret', '/assets/%00', '/assets/%ZZ']) {
    const res = response();
    serveWebApp({ method: 'GET' }, res, route, root);
    assert.equal(res.status, 403);
  }
  fs.symlinkSync(__filename, path.join(root, 'web', '_expo', 'escaped.js'));
  const escape = response();
  serveWebApp({ method: 'GET' }, escape, '/_expo/escaped.js', root);
  assert.equal(escape.status, 403);
});

test('missing browser build fails explicitly instead of showing a marketing page', () => {
  const res = response();
  serveWebApp({ method: 'GET' }, res, '/sign-up', path.join(os.tmpdir(), 'missing-kirayedar-build'));
  assert.equal(res.status, 503);
  assert.match(res.body, /App build is not available/);
});
