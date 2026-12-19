---
name: Dependency compatibility and audit honesty
description: Why API validation upgrades must not be forced into Expo, and how to treat local security backports.
---

Keep application validation upgrades separate from SDK/toolchain compatibility. Prefer compatible parent updates; when none exists, a narrow, tested security backport is safer than globally forcing an ESM or major-API replacement into Expo.

**Why:** The SDK can still require a legacy validator even after the API is upgraded. Its CommonJS URL-decoding consumer also expects a callable export, which newer ESM-only replacements do not preserve.

**How to apply:** Resolve tests through the actual consuming dependency, preserve generator/runtime alignment, and retain tracked patches during installation and release builds. Consult `DEPENDENCY_SECURITY.md` before changing these dependencies. A version-based audit can still flag a patched package: never suppress it or claim a clean scan. Residual exposure needs an explicit release decision.

For legacy Zod collection mitigation, reject oversized input before entering the
legacy parser; adding an array maximum alone is not an adequate early-termination
guarantee. Bound aggregate nodes/characters and streamed output accumulation as
well as individual arrays, strings and chunks.

**Why:** The vulnerability concerns issue accumulation during parsing. Limits
applied after parsing, or V8's maximum string size, do not provide a practical
memory boundary. Installed development plugins still execute trusted JavaScript;
schema bounds do not sandbox that code.

**How to apply:** Keep consumer-resolved constrained-heap regression coverage and
require an explicit exposure review when development plugins are added. Prefer
a verified upstream replacement once one preserves Expo's validator contract.

The owner explicitly accepted the residual patched Expo/Zod tooling risk for
trusted development and builds only, not public release or untrusted plugins.

**Why:** No compatible patched Zod 3 parent was available; the owner reviewed the
bounded mitigation and the still-visible audit warning before accepting that
restricted scope.

**How to apply:** Preserve the mitigation and advisory visibility. Do not reuse
this acceptance to approve publishing, remove patches, or expand plugin exposure;
those changes require a new review. See `DEPENDENCY_SECURITY.md` for the reviewed
boundaries and outstanding controls.
