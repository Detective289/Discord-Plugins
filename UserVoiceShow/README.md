# UserVoiceShow

JavaScript plugin for Sunbird / Discord Phoenix.

## Gateway diagnostics

Version 1.6.0 inspects the actual `phoenix.gateway` properties exposed by the installed Sunbird build. At startup it logs:

- the gateway property names visible to this build;
- properties whose names contain `voice` or `passive`;
- whether known voice dispatch handles are available;
- whether listeners could be attached;
- the top-level payload keys when a candidate event arrives (payload values are not logged).

This is intended to identify whether the installed Phoenix build exposes incoming voice-state events to JavaScript. It does not invent a raw gateway API or bypass Phoenix's plugin permissions.

## Install

Install this file in Sunbird's Plugins page:

- [UserVoiceShow.js](https://raw.githubusercontent.com/Detective289/Discord-Plugins/main/UserVoiceShow/UserVoiceShow.js)

After enabling or reloading it, open Sunbird's plugin logs / DevTools console and look for messages beginning with `[UserVoiceShow]`.

If the output says no voice-state gateway handles are exposed, the current Sunbird build does not provide the required incoming event handle to this JavaScript plugin. Send the complete `Gateway inspection` lines to the developer so the compatibility can be assessed.

## License

EUPL-1.2. See [LICENSE-EUPL-1.2.txt](../LICENSE-EUPL-1.2.txt).
