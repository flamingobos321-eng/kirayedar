const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateReleaseEnvironment } = require('./release-config');
const { resolveStaticPath } = require('../server/safe-path');

test('static paths cannot escape into sibling directories or encoded traversal', () => {
  const root = '/app/static-build';
  for (const input of ['/../secret', '/%2e%2e/secret', '/%2e%2e/static-build-old/secret', '/a/%2e%2e/%2e%2e/secret', '/%00', '/..\\secret', '/%ZZ']) {
    assert.equal(resolveStaticPath(root, input), null, input);
  }
  assert.equal(resolveStaticPath(root, '/ios/manifest.json'), '/app/static-build/ios/manifest.json');
});
test('production releases cannot silently use preview hosts or test authentication', () => {
  assert.doesNotThrow(() => validateReleaseEnvironment({}));
  assert.throws(() => validateReleaseEnvironment({ APP_ENV: 'production' }), /Production build blocked/);
  const valid = { APP_ENV: 'production', EXPO_PUBLIC_API_URL: 'https://api.synthetic-release.test',
    EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_live_synthetic_test_only' };
  assert.doesNotThrow(() => validateReleaseEnvironment(valid));
  for (const url of ['http://api.example.com', 'https://test.replit.dev', 'https://name:password@api.example.com', 'https://api.example.com?token=secret']) {
    assert.throws(() => validateReleaseEnvironment({ ...valid, EXPO_PUBLIC_API_URL: url }), /Production build blocked/);
  }
  assert.throws(() => validateReleaseEnvironment({ ...valid, EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_synthetic' }), /production Clerk/);
});

test('static config preserves confirmed identity and permission restrictions', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const config = require('../app.json').expo;
  for (const file of ['app.config.js', 'app.config.ts']) {
    assert.equal(fs.existsSync(path.join(__dirname, '..', file)), false);
  }
  assert.equal(config.ios.bundleIdentifier, 'com.vian.mykirayedar');
  assert.match(config.ios.buildNumber, /^\d+$/);
  assert.ok(Number(config.ios.buildNumber) >= 3, 'Do not reuse the reported TestFlight builds 1 or 2');
  assert.equal(config.android.versionCode, 1);
  assert.equal(config.android.package, 'com.vian.mykirayedar');
  assert.deepEqual(config.android.blockedPermissions, [
    'android.permission.ACCESS_FINE_LOCATION', 'android.permission.ACCESS_COARSE_LOCATION', 'android.permission.RECORD_AUDIO',
  ]);
  assert.equal(config.extra, undefined, 'No environment values should be embedded in static config');
});

test('production checks do not depend on dynamic config or APP_ENV alone', () => {
  const valid = { EXPO_PUBLIC_API_URL: 'https://api.synthetic-release.test', EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_live_synthetic_test_only' };
  for (const marker of [{ APP_ENV: 'production' }, { EAS_BUILD_PROFILE: 'production' }, { NODE_ENV: 'production' }]) {
    assert.doesNotThrow(() => validateReleaseEnvironment({ ...valid, ...marker }));
    assert.throws(() => validateReleaseEnvironment(marker), /Production build blocked/);
  }
  const options = { force: true };
  assert.doesNotThrow(() => validateReleaseEnvironment(valid, undefined, options));
  assert.throws(() => validateReleaseEnvironment({}, undefined, options), /Production build blocked/);
  assert.throws(() => validateReleaseEnvironment({ ...valid, IOS_BUNDLE_IDENTIFIER: 'com.other.app' }, undefined, options), /conflicts/);
  assert.throws(() => validateReleaseEnvironment(valid, { ios: {} }, options), /confirmed registered/);
  assert.doesNotThrow(() => validateReleaseEnvironment(valid, undefined, { ...options, platform: 'android' }));
  const missingAndroid = structuredClone(require('../app.json').expo);
  delete missingAndroid.android.package;
  assert.throws(() => validateReleaseEnvironment(valid, missingAndroid, { ...options, platform: 'android' }), /android.package/);
  assert.throws(() => validateReleaseEnvironment({ ...valid, EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: '', CLERK_PUBLISHABLE_KEY: valid.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY }, undefined, options), /production Clerk/);
  for (const url of ['https://api.synthetic-release.test/api', 'https://localhost', 'https://127.0.0.1', 'https://[::1]', 'https://api.example.com']) {
    assert.throws(() => validateReleaseEnvironment({ ...valid, EXPO_PUBLIC_API_URL: url }, undefined, options), /Production build blocked/);
  }
});
