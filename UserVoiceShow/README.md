# UserVoiceShow

JavaScript plugin for Sunbird / Discord Phoenix.

## Desktop compatibility and permissions

The plugin targets Sunbird Desktop (`// @platform desktop`). It subscribes to the Phoenix JavaScript gateway signals using their camelCase names, including `voiceStateUpdate`, `voiceStateUpdateBatch`, `passiveUpdateV2`, and `readySupplemental`.

**Grant the plugin's `gateway` permission in Sunbird.** Phoenix only places incoming gateway handles on `phoenix.gateway` when that permission is granted. `gateway.onSend` may still be present without incoming gateway access; it observes outgoing frames only and cannot track other members.

Version 1.7.0 probes the camelCase signal names, seeds state from supplemental/guild payloads, and processes live voice-state changes and removals. The actual indicators appear only when the running Desktop build exposes the relevant signals and the permission is granted.

If logs say no incoming gateway signals are available, check the plugin's permission/grant settings first. After granting `gateway`, reload the plugin and look for `Voice-related gateway listeners attached` and `Gateway event received` log entries.
## Install

Install the single maintained plugin file:

- [UserVoiceShow.js](https://raw.githubusercontent.com/Detective289/Discord-Plugins/main/UserVoiceShow/UserVoiceShow.js)

After enabling or reloading it, inspect the plugin logs for messages beginning with `[UserVoiceShow]`.

## Troubleshooting

If the plugin reports no incoming gateway signals after reload:

1. Open Sunbird's plugin details/permissions for `UserVoiceShow`.
2. Make sure the `gateway` permission is granted.
3. Reload the plugin (or restart Sunbird Desktop if the permission change requests it).
4. Check for `Voice-related gateway listeners attached` in the plugin log.

If the permission is granted but no voice signals are exposed, the installed Sunbird build does not provide those events to JavaScript plugins; the plugin cannot synthesize other members' voice states from `gateway.onSend`.
## License

EUPL-1.2. See [LICENSE-EUPL-1.2.txt](../LICENSE-EUPL-1.2.txt).
