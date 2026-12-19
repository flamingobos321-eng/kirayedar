/** Pure release checks. Never print environment values or credentials. */
function validateReleaseEnvironment(env, config = require('../app.json').expo, { force = false, platform = 'ios' } = {}) {
  if (!force && env.APP_ENV !== 'production' && env.EAS_BUILD_PROFILE !== 'production' && env.NODE_ENV !== 'production') return;
  const failures = [];
  try {
    const url = new URL(env.EXPO_PUBLIC_API_URL);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
        url.pathname !== '/' ||
        /(^|\.)(localhost|local|internal|replit\.dev|example\.(com|org|net))$/.test(url.hostname) ||
        /^[\d.]+$/.test(url.hostname) || url.hostname.includes(':')) throw new Error();
  } catch { failures.push('Set EXPO_PUBLIC_API_URL to the published HTTPS backend origin, without /api, not a development preview.'); }
  // Static app.json no longer copies a server environment variable into extra.
  // Expo must inline this exact public variable in the client bundle.
  const key = env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY || '';
  if (!key.startsWith('pk_live_')) failures.push('A production Clerk publishable key is required; test accounts/keys are development-only.');
  const identifiers = platform === 'android'
    ? [['ANDROID_PACKAGE', config.android?.package, 'android.package']]
    : [['IOS_BUNDLE_IDENTIFIER', config.ios?.bundleIdentifier, 'ios.bundleIdentifier']];
  for (const [name, identifier, field] of identifiers) {
    if (!/^[a-zA-Z][a-zA-Z0-9]*(\.[a-zA-Z][a-zA-Z0-9]*)+$/.test(identifier || '')) {
      failures.push(`Set ${field} in app.json to the confirmed registered store identifier.`);
    }
    if (env[name] && env[name] !== identifier) {
      failures.push(`${name} conflicts with app.json; environment overrides are not supported.`);
    }
  }
  if (failures.length) throw new Error('Production build blocked:\n' + failures.map(s => '- ' + s).join('\n'));
}
module.exports = { validateReleaseEnvironment };

if (require.main === module) {
  try {
    // The CLI is also the native post-install guard. Resolve the managed
    // public value before applying the unchanged fail-closed validation.
    const { getBuildPublicKey } = require('./build-environment');
    validateReleaseEnvironment({
      ...process.env,
      EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: getBuildPublicKey(process.env),
    }, undefined, {
      force: true,
      platform: process.argv.includes('--android') ? 'android' : 'ios',
    });
    console.log('Release configuration checks passed. This is NOT privacy/recovery clearance or submission approval.');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
