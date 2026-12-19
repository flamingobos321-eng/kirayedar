/** Public client configuration shared by the native and browser exporters. */
function getBuildPublicKey(env) {
  // Replit injects the managed publishable key at Publish time. Only this
  // public value is forwarded; production validation still rejects test keys.
  return env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY || env.CLERK_PUBLISHABLE_KEY || '';
}

function getBuildEnvironment(env, domain, replId) {
  const configuredProxy = env.EXPO_PUBLIC_CLERK_PROXY_URL || env.CLERK_PROXY_URL || '/api/__clerk';
  const proxyUrl = new URL(configuredProxy, `https://${domain}`).href;
  const backend = new URL(env.EXPO_PUBLIC_API_URL);
  const proxy = new URL(proxyUrl);
  if (proxy.origin !== backend.origin || proxy.pathname !== '/api/__clerk' ||
      proxy.search || proxy.hash || proxy.username || proxy.password) {
    throw new Error('Release authentication must use the production backend /api/__clerk proxy.');
  }
  const buildVariables = new Set([
    'PATH', 'HOME', 'TMPDIR', 'PNPM_HOME', 'XDG_CACHE_HOME', 'XDG_CONFIG_HOME',
    'NODE_ENV', 'APP_ENV', 'CI', 'EAS_BUILD_PROFILE', 'EAS_BUILD_PLATFORM',
    'LD_LIBRARY_PATH', 'NIX_LD', 'NIX_LD_LIBRARY_PATH', 'EXPO_NO_TELEMETRY',
  ]);
  const publicEnvironment = Object.fromEntries(Object.entries(env).filter(
    ([name]) => buildVariables.has(name) || name.startsWith('EXPO_PUBLIC_'),
  ));
  return {
    ...publicEnvironment,
    EXPO_NO_DOTENV: '1',
    EXPO_PUBLIC_DOMAIN: domain,
    EXPO_PUBLIC_REPL_ID: replId,
    EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: getBuildPublicKey(env),
    EXPO_PUBLIC_CLERK_PROXY_URL: proxyUrl,
  };
}

module.exports = { getBuildEnvironment, getBuildPublicKey };
