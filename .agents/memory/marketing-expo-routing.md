---
name: Marketing and Expo routing
description: Why the marketing page must be served ahead of Expo's development middleware.
---

Keep browser marketing documents distinct from native Expo requests, while
retaining one managed service for the mobile artifact.

**Why:** Expo prepends its manifest/browser HTML handler before custom Metro
middleware, so a normal Metro middleware extension cannot reliably replace the
root landing page. A browser-document-only front proxy avoids changing Expo
internals or native routes.

**How to apply:** Preserve platform/protocol headers and the original URLs when
forwarding manifests, bundles, status probes and websocket upgrades. Never expose
the private Metro port in generated preview URLs.

The public website must be fully customer-facing, not a development or Expo Go
preview page. Do not add developer QR codes, preview installation instructions
or testing links to the customer site.

**Why:** The user explicitly wants a live customer website where people discover
the app, not a development handoff page.

**How to apply:** Use customer-focused app download calls to action. Link only
verified store listings; until those exist, state availability honestly rather
than linking customers to Expo Go. Preserve native development routing privately.
