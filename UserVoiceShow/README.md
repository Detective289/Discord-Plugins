# UserVoiceShow

JavaScript plugin for Sunbird / Discord Phoenix.

## Desktop compatibility and permissions

The plugin targets Sunbird Desktop (`// @platform desktop`). It subscribes to the Phoenix JavaScript gateway signals using their camelCase names, including `voiceStateUpdate`, `voiceStateUpdateBatch`, `passiveUpdateV2`, and `readySupplemental`.

**The `gateway` permission is declared in the JavaScript metadata at the very top of the file.** Sunbird only parses `// @` metadata before any block comment or executable code; placing a `/* ... */` copyright header first makes the permission declaration invisible. Version 1.12.0 fixes the metadata order. After updating/reinstalling the file, open its permissions page and grant `Gateway events` if Sunbird asks for approval. Phoenix only places incoming gateway handles on `phoenix.gateway` when that permission is granted. `gateway.onSend` may still be present without incoming gateway access; it observes outgoing frames only and cannot track other members.

Version 1.12.0 adds shared voice details to the profile section. When a tracked user is in a server voice channel, their profile shows the voice-channel name, server name, and other tracked members in that same channel. Group calls and non-server voice states are excluded. Names are taken from gateway voice-state and guild/channel metadata when the Desktop build supplies them.

If logs say no incoming gateway signals are available, check the plugin's permission/grant settings first. After granting `gateway`, reload the plugin and look for `Gateway event received`, `Voice state data received`, and `Member-list render confirmed` log entries.
## Install

Install the single maintained plugin file:

- [UserVoiceShow.js](https://raw.githubusercontent.com/Detective289/Discord-Plugins/main/UserVoiceShow/UserVoiceShow.js)

After enabling or reloading it, inspect the plugin logs for messages beginning with `[UserVoiceShow]`.

## Troubleshooting

If the plugin reports no incoming gateway signals after reload:

1. Update or reinstall the version 1.12.0 `UserVoiceShow.js` file.
2. Open Sunbird's plugin details/permissions for `UserVoiceShow`.
3. Grant `Gateway events` if it is listed as awaiting approval.
4. Reload the plugin (or restart Sunbird Desktop if the permission change requests it).
5. Check for `Voice-related gateway listeners attached` in the plugin log.

If the permission is granted but no voice signals are exposed, the installed Sunbird build does not provide those events to JavaScript plugins; the plugin cannot synthesize other members' voice states from `gateway.onSend`.
## License

EUPL-1.2. See [LICENSE-EUPL-1.2.txt](../LICENSE-EUPL-1.2.txt).


## Console messages

Version 1.12.0 keeps the console focused on important lifecycle information:
- **Info:** plugin loaded, gateway connection count, each UI surface enabled, and plugin unloaded.
- **Warnings/errors:** missing permissions or unsupported UI surfaces, registration/subscription failures, and runtime processing/rendering errors.
- It does not print every voice event or routine state update.

## Desktop display surfaces

- **Member list:** a voice icon appears beside a connected member; mute/deafen uses a red status icon.
- **Message headers:** the same status is shown beside the message author's name where the Desktop build supports the decoration.
- **Profiles:** the profile's main tab gets a **Voice status** section with readable text (for example, "In voice · Muted · Deafened").

The plugin refreshes the affected user's decorations when their voice state changes. The profile section is a live status row, not a separate profile tab. These surfaces require a Phoenix Desktop build that implements the corresponding public decoration APIs.


## Automatic updates from GitHub

UserVoiceShow is published as a Sunbird JavaScript plugin repository entry. Add this repository once in Sunbird's plugin repositories:

`https://raw.githubusercontent.com/Detective289/Discord-Plugins/main/UserVoiceShow/external.json`

Then install **UserVoiceShow** from that repository entry (rather than installing the standalone raw `.js` URL). Sunbird records the repository source for that installation and checks it for newer plugin contents during its normal plugin update checks. Future pushes that change `UserVoiceShow.js` on `main` are served from the same URL, so users do not need a new install link or a separate updater script.

**Important:** Existing copies installed directly from a file or raw `.js` URL are not automatically linked to this repository. To receive repository updates, add the repository and replace/reinstall the existing copy from its **UserVoiceShow** entry once. Users who already installed from this repository do not need to repeat this step.

This uses Sunbird's built-in repository/update mechanism; it does not require GitHub Actions or a background updater inside the plugin.


## Profile details and API limitations

The member-list icon remains a status indicator. Phoenix's documented member-decoration API does not expose a hover callback or a custom tooltip anchored to that icon, so this plugin does not pretend to provide an icon-hover popup. The detailed information is shown in the user's **Voice status** profile section instead.

The profile section lists only members tracked in the same guild and voice channel. Display names and channel/server names depend on the gateway payloads and cached metadata exposed by the running Sunbird Desktop build; if that build omits a name, the section uses a safe fallback. No quick-join action is included.
