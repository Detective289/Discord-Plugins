# ValidUser — Sunbird native plugin

This folder contains the **native Rust/Wasm plugin source** for Sunbird Phoenix. It is not a JavaScript external plugin and cannot be installed by adding it to a JS `external.json` catalog.

## What it does

- Detects user mentions that are missing from Phoenix's user cache.
- Scans message content, embeds, and forwarded-message snapshots.
- Checks Phoenix's local user cache before requesting missing profiles.
- Resolves profiles sequentially with rate-limit handling and bounded queues.
- Adds resolved users back to the message's mention data and refreshes the message so the client can render the real user instead of `@unknown-user`.
- Learns users from message history and profile responses.
- Uses Sunbird's `OpenUnloadedUsers` tweak so clicking an unloaded mention can open its profile and help resolve it.

**Behavior difference:** Vencord's implementation fetches on hover and swaps the React mention component. Sunbird's native implementation resolves missing users through Phoenix's message rewrite hooks and profile lookup. It is the supported native route; the public JS API does not expose the React mention component patch or the same cache/message rewrite access.

## Build / integration

The source is laid out like Sunbird's native plugin crate. Copy `native/` to `plugins/valid-user/` in a Sunbird source checkout and use the Sunbird workspace build. The upstream Sunbird plugins workspace already includes `valid-user`; standalone `cargo build` from this repository folder will not work because `sunbird-sdk` is a workspace dependency.

The official Sunbird project already contains this plugin. This folder is a separately maintained source snapshot for this plugin collection.

## Attribution and license

Native implementation is from [Sunbird's valid-user plugin](https://github.com/sunbird-tools/sunbird/tree/1ce243825e8526a5473e549fc22fb941a90ba768/plugins/valid-user), authored upstream by **yuax**. Upstream source is licensed under **EUPL-1.2**. The upstream author and license are retained; this repository also includes the EUPL-1.2 license text.

Vencord reference: https://github.com/Vendicated/Vencord/blob/main/src/plugins/validUser/index.tsx
