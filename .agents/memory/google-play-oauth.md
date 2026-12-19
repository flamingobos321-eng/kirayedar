---
name: Google Play connector OAuth
description: Distinguish missing authorisation-request scopes from Cloud consent and Play permissions.
---

A Google error saying `Missing required parameter: scope` concerns the outgoing
OAuth authorisation request. Declaring `androidpublisher` under Cloud Data Access
does not insert that parameter into a connector-generated request.

**Why:** During setup on 29 October 2026, screenshots confirmed the consent scope
was saved and the owner was an authorised test user, but a fresh connection
attempt still failed with the same missing-parameter error. The exposed
connector dialog offered only Connect, not editable request scopes.

**How to apply:** Reassess current connector capabilities before retrying; this
may be fixed later. If this exact error persists with those prerequisites
verified, do not repeat project creation, secret rotation, consent publishing
or Play-project linking as remedies. The request builder/configuration needs
correction. Do not claim the connector is connected or paid purchases work.
Keep connector management access distinct from native purchase implementation.
