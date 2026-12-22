# BlurNsfw — Sunbird native plugin

This folder contains the **native Rust/Wasm plugin source** for Sunbird Phoenix. It is not a JavaScript external plugin and cannot be installed by adding it to a JS `external.json` catalog.

## What it does

- Conceals image, video, and GIF attachments in channels marked NSFW.
- Conceals matching image/video/GIF link previews.
- Handles newly received and edited messages, loaded history, pins, search results, and forwarded message snapshots.
- Includes settings for images, videos, GIFs, and ignoring your own messages.
- Uses Discord's native spoiler reveal interaction (click to reveal).

**Behavior difference:** this is not Vencord's CSS blur-on-hover effect. Sunbird's supported native rewrite hooks allow reliable spoiler concealment, while the documented JS plugin API does not expose the message-render class patch required for Vencord's exact effect.

## Build / integration

The source is laid out like Sunbird's native plugin crate. Copy `native/` to `plugins/blur-nsfw/` in a Sunbird source checkout and use the Sunbird workspace build. The upstream Sunbird plugins workspace already includes `blur-nsfw`; standalone `cargo build` from this repository folder will not work because `sunbird-sdk` is a workspace dependency.

The official Sunbird project already contains this plugin. This folder is a separately maintained source snapshot for this plugin collection.

## Attribution and license

Native implementation is from [Sunbird's blur-nsfw plugin](https://github.com/sunbird-tools/sunbird/tree/1ce243825e8526a5473e549fc22fb941a90ba768/plugins/blur-nsfw), authored upstream by **toxin.zero**. Upstream source is licensed under **EUPL-1.2**. The upstream author and license are retained; this repository also includes the EUPL-1.2 license text.

Vencord reference: https://github.com/Vendicated/Vencord/blob/main/src/plugins/blurNsfw/index.ts
