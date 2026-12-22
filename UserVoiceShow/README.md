# UserVoiceShow

JavaScript plugin for Sunbird / Discord Phoenix.

## Current compatibility status

The plugin registers its member-list, message-header, and profile decorations, and inspects the gateway handles exposed by the installed Phoenix build.

**Important:** The tested Phoenix build exposed only `onSend`. It did not expose incoming voice-state events such as `VOICE_STATE_UPDATE` or `VOICE_STATE_UPDATE_BATCH`. Therefore live voice membership, mute, and deafen indicators cannot receive data on that build and remain inactive. This is a host API limitation, not a problem that can be solved by guessing event names.

The plugin logs the gateway properties it can inspect and reports whether voice-related handles are available. It does not use undocumented Discord internals, scrape UI state, or fake voice status.

## Install

Install the single maintained plugin file:

- [UserVoiceShow.js](https://raw.githubusercontent.com/Detective289/Discord-Plugins/main/UserVoiceShow/UserVoiceShow.js)

After enabling or reloading it, inspect the plugin logs for messages beginning with `[UserVoiceShow]`.

## What is needed for full functionality

Sunbird must expose incoming voice-state dispatches to JavaScript plugins through its supported Phoenix API. Once those handles are available, this plugin can subscribe to them and populate the indicators.

## License

EUPL-1.2. See [LICENSE-EUPL-1.2.txt](../LICENSE-EUPL-1.2.txt).
