---
name: Payment-backed access
description: Billing invariants for refunds, delayed captures and replacement subscriptions.
---

Paid access must have an identifiable qualifying, unrefunded payment behind it, not merely an active provider membership and a future renewal date. For these 30-day packages, cap access at both the funded charge window and the provider's period end.

**Why:** A refunded membership can remain provider-active, and a failed renewal can still advance provider period dates. A delayed capture must not reuse an old charge to manufacture another month of access.

**How to apply:** Preserve payment proof and the paid-through deadline whenever changing reconciliation. Anchor the maximum funded window to charge creation, not a later capture/retry time. Separately require fresh provider-confirmed termination before replacing an old subscription binding: losing access does not mean it cannot charge again.
