---
name: Isolate mobile release bundling
description: Why mobile packaging must own a temporary Metro server in this multi-artifact workspace.
---

Mobile packaging must use its own isolated Metro instance, not assume the standard port belongs to this mobile app or reuse an already-running preview.

**Why:** The Canvas preview can occupy Metro's usual port in this workspace. A build then either prompts for another port and fails non-interactively, or risks reading another project's bundles. Reusing a mobile preview would also retain the preview's build-time backend/key configuration rather than the release configuration.

**How to apply:** Allocate a dedicated build port, validate Metro's actual health response, pass the port consistently to manifest/bundle/asset requests, and shut down only the build-owned process. Keep runtime API credentials and release settings separate from preview settings.

Managed-workflow reconfiguration can leave a previous preview listener alive. Confirm readiness from the new workflow's logs, not merely a successful HTTP response or screenshot.

**Why:** Registering a validation command refreshed the managed services, but an old Metro still answered while the new Metro waited at a port-selection prompt; Vite similarly drifted to another port.

**How to apply:** Inspect listener identity and process ancestry before restarting again. Remove only confirmed stale listeners, keep the assigned ports, and use the existing managed workflows rather than adding duplicate services.

Static Expo configuration must use build-time public variables directly rather
than relying on a dynamic config to copy a server variable into `extra`.

**Why:** Expo Launch requires static configuration, while preview startup can
still map the development publishable key. A preview that works does not prove
the production bundler receives its required public authentication variable.

**How to apply:** Validate the exact public variables consumed by the client in
release builds. Keep configuration checks distinct from privacy/recovery and
submission approval; never embed server credentials in static config.

Stored environment inventories alone do not establish which managed Clerk
public key an Expo Launch build receives.

**Why:** Replit injects managed development/production keys at Publish time.
An absent saved public variable is not proof that an installed binary lacks it.

**How to apply:** Follow the canonical managed-public-key forwarding at build
entry points, keep production test-key rejection and server-secret filtering,
and verify the actual signed binary. Do not ask the owner to manually replace
managed Clerk keys or infer an installed build's configuration from preview.

## Native startup evidence

Do not treat a working browser preview or an exported iOS JavaScript bundle as
proof that a TestFlight installation starts successfully.

**Why:** Native splash, font and module initialization can fail before the
first React screen, and an installed build may not contain the source being
inspected. A web publication does not establish that its changes reached the
installed native binary.

**How to apply:** Identify the installed version/build, tie the signed binary
to its source, and verify cold launch on the actual device before declaring
a native startup failure fixed. Synthetic-config compilation is only a build
check, never a distributable release or production-authentication test.
