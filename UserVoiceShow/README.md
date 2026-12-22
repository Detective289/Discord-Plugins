# UserVoiceShow

JavaScript plugin for Sunbird / Discord Phoenix Desktop.

## Current version

**1.16.0** adds an **Open voice channel** action to the native voice-information sheet. It uses Discord's `discord://-/channels/<guild>/<channel>` deep link to navigate to that channel; it does not force a voice connection.

## Desktop compatibility and permissions

The plugin targets Sunbird Desktop (// @platform desktop) and requires the **Gateway** permission. Sunbird only exposes incoming gateway signals through phoenix.gateway when this permission is granted.

After installing/updating, open the plugin's details and make sure **Gateway events** is granted. Reload the plugin, then check for these important log messages:

- Voice-state tracking connected.
- Available voice-related gateway signals: ...
- Gateway signal received: ... (once per signal type)
- Profile voice tab render confirmed. (after opening a tracked user's profile)

If voiceStateUpdate is unavailable, the plugin cannot see other members' voice states on that Sunbird build. The outgoing gateway.onSend hook is not a substitute. The user context-menu action is now registered as always visible; if it still does not appear, the Sunbird Desktop build has not successfully hooked its native user context menu. The JavaScript plugin cannot create that missing native menu hook by itself. Check the startup log for "User voice information menu registration failed" and share the exact error.

## Features

- **Member list:** a speaker icon beside a member who is currently in a server voice channel.
- **Message headers:** a voice indicator beside the message author where the Desktop build supports it.
- **User context menu:** right-click a member and choose **Show voice information** (the action remains visible even if the local voice-state cache is empty) to open a native sheet with the server name, voice-channel name, and everyone currently tracked in that channel, including mute/deafen state. The sheet also offers **Open voice channel** to navigate to that channel.
- **Profile Voice status tab:** also shows the voice-channel name, server name, other tracked members in the same channel, and mute/deafen state.
- **Live refresh:** voice-state changes, member moves, disconnects, guild removal, and settings changes refresh the affected user's decoration and profile tab.
- **Initial state recovery:** reads the login supplemental snapshot as well as live voice-state updates and passive voice-state deltas.

Only server voice channels are displayed. Group calls and other non-server calls are excluded.

## Indicator interaction limitation

Phoenix's member-decoration API only renders text/icons; it has no per-icon hover or click callback. The current Desktop `ui.onEvent` implementation handles message-row clicks, not member-row clicks. `discord.voice` only supports mute, deafen and leave, while the native voice-join hook is a Rust/Wasm plugin interface that filters an existing join request rather than exposing a JavaScript join command. Therefore this JavaScript build cannot safely reproduce Vencord's hover tooltip, indicator click, or double-click-to-join. The supported alternative is the user context menu and its **Open voice channel** navigation action. Opening the channel is not the same as joining it.

## Install

Install the plugin from the Sunbird repository index:

https://raw.githubusercontent.com/Detective289/Discord-Plugins/main/UserVoiceShow/external.json

The maintained JavaScript file is:

https://raw.githubusercontent.com/Detective289/Discord-Plugins/main/UserVoiceShow/UserVoiceShow.js

If the plugin was previously installed directly from a raw file URL, reinstall it from the repository entry once so Sunbird associates it with the update source.

## Troubleshooting

1. Update to version **1.16.0** and reload the plugin (restart Sunbird Desktop if required).
2. Confirm the plugin has the **Gateway** permission.
3. Check that the log says Voice-state tracking connected.
4. Have another member join or move between server voice channels after the plugin has loaded.
5. Open that member's profile and select **Voice status**.

If the log says voiceStateUpdate gateway signal is unavailable, send the complete UserVoiceShow startup logs and your Sunbird version. If the signal is absent from the API build, no plugin-side parser can recover the missing live data.

## License

EUPL-1.2. See [LICENSE-EUPL-1.2.txt](../LICENSE-EUPL-1.2.txt).
