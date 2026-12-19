---
name: Expo Router link compatibility
description: Native preview can crash after sign-in when Link asChild receives style arrays.
---

Flatten style arrays on the immediate child of Expo Router `Link asChild`.

**Why:** The installed Expo Router's Slot rejects style arrays at runtime. A normal typecheck passes, and unauthenticated screenshots cannot detect the resulting crash on Home.

**How to apply:** Use `StyleSheet.flatten` for these immediate children or navigate with a direct router action. Do not flatten every unrelated view.
