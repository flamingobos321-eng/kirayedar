const { getDefaultConfig } = require('expo/metro-config');
const { validateReleaseEnvironment } = require('./scripts/release-config');
const { getBuildPublicKey } = require('./scripts/build-environment');

// Expo's native compiler can start Metro without scripts/build.js. Forward
// only the managed public key before Expo inlines EXPO_PUBLIC_* references.
const publishableKey = getBuildPublicKey(process.env);
if (publishableKey) process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY = publishableKey;
// Preserve fail-closed production bundling without unsupported dynamic Expo config.
validateReleaseEnvironment(process.env);

module.exports = getDefaultConfig(__dirname);
