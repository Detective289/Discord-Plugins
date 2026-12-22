// @name UserVoiceShow
// @description Shows live voice, mute, and deafen indicators on supported Phoenix Desktop builds.
// @version 1.9.0
// @author Hyper_DetecTive
// @platform desktop
// @permissions gateway

/*
 * UserVoiceShow — Sunbird / Discord Phoenix plugin.
 * Built by Hyper_DetecTive.
 * Uses the public Phoenix plugin API documented in crates/runtime/phoenix.d.ts.
 * SPDX-License-Identifier: EUPL-1.2
 */
"use strict";

const settings = phoenix.settings.define({
  memberList: {
    type: "switch",
    title: "Show in member list",
    description: "Show voice status beside names in member lists.",
    default: true,
    onChange: () => refreshAll(),
  },
  messageHeaders: {
    type: "switch",
    title: "Show in message headers",
    description: "Show voice status beside message authors.",
    default: true,
    onChange: () => refreshAll(),
  },
  profiles: {
    type: "switch",
    title: "Show in profiles",
    description: "Show voice status in user profile sections.",
    default: true,
    onChange: () => refreshAll(),
  },
  muteState: {
    type: "switch",
    title: "Show mute and deafen state",
    default: true,
    onChange: () => refreshAll(),
  },
});

const states = new Map();
let removeMember;
let removeHeader;
let removeProfile;
let active = true;

function log(level, ...args) {
  try { phoenix.log[level]("[UserVoiceShow]", ...args); } catch (_) {}
}

function id(value) {
  return value == null || value === "" ? null : String(value);
}

function redraw(userId) {
  const user = id(userId);
  if (!user) return;
  try { removeMember?.update?.(user); } catch (_) {}
  try { removeHeader?.update?.(user); } catch (_) {}
  try { removeProfile?.update?.(user); } catch (_) {}
}

function refreshAll() {
  for (const userId of states.keys()) redraw(userId);
}

function setState(userId, next) {
  const user = id(userId);
  if (!user) return;

  const previous = states.get(user);
  if (!next || !next.channelId) {
    if (states.delete(user)) redraw(user);
    return;
  }

  if (
    !previous ||
    previous.channelId !== next.channelId ||
    previous.guildId !== next.guildId ||
    previous.muted !== next.muted ||
    previous.deafened !== next.deafened
  ) {
    states.set(user, next);
    redraw(user);
  }
}

function parseVoiceState(payload, inheritedGuildId = null) {
  if (!payload || typeof payload !== "object") return;

  const userId = id(payload.user_id ?? payload.userId);
  if (!userId) return;

  const channelId = id(payload.channel_id ?? payload.channelId);
  if (!channelId) {
    setState(userId, null);
    return;
  }

  setState(userId, {
    channelId,
    guildId: id(payload.guild_id ?? payload.guildId) ?? inheritedGuildId,
    muted: !!(payload.self_mute ?? payload.selfMute) || !!payload.mute,
    deafened: !!(payload.self_deaf ?? payload.selfDeaf) || !!payload.deaf,
  });
}

function parseVoicePayload(payload, inheritedGuildId = null) {
  if (!active || payload == null) return;

  if (Array.isArray(payload)) {
    for (const item of payload) parseVoicePayload(item, inheritedGuildId);
    return;
  }
  if (typeof payload !== "object") return;

  // READY_SUPPLEMENTAL contains guild objects with an id and voice_states.
  const guildId = id(payload.guild_id ?? payload.guildId) ??
    (payload.voice_states != null ? id(payload.id) : null) ??
    inheritedGuildId;

  if (payload.user_id != null || payload.userId != null) {
    parseVoiceState(payload, guildId);
  }

  for (const key of ["voice_states", "voiceStates", "updated_voice_states", "voice_state_updates"]) {
    if (payload[key] != null) parseVoicePayload(payload[key], guildId);
  }
  if (payload.guilds != null) parseVoicePayload(payload.guilds, null);

  if (Array.isArray(payload.removed_voice_states)) {
    for (const removed of payload.removed_voice_states) {
      const userId = id(typeof removed === "object" && removed !== null
        ? (removed.user_id ?? removed.userId ?? removed.id) : removed);
      if (userId) setState(userId, null);
    }
  }
}

const VOICE_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="currentColor" d="M3 9v6h4l5 5V4L7 9H3zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zm-2.5-8.8v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/></svg>';
const MUTED_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="currentColor" d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.93V21h2v-3.07A7 7 0 0 0 19 11h-2zM3.3 4.7l1.4-1.4 16 16-1.4 1.4z"/></svg>';
const DEAFENED_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="currentColor" d="M12 2a9 9 0 0 0-9 9v7a3 3 0 0 0 3 3h3v-8H5v-2a7 7 0 0 1 14 0v2h-4v8h3a3 3 0 0 0 3-3v-7a9 9 0 0 0-9-9zM3.3 4.7l1.4-1.4 16 16-1.4 1.4z"/></svg>';

function rendered(userId) {
  const state = states.get(id(userId));
  if (!state) return null;

  let text = "In voice";
  let color = 0xFF23A55A;
  let svg = VOICE_ICON;

  if (settings.muteState && state.deafened) {
    text = "Deafened";
    color = 0xFFF23F43;
    svg = DEAFENED_ICON;
  } else if (settings.muteState && state.muted) {
    text = "Muted";
    color = 0xFFF23F43;
    svg = MUTED_ICON;
  }

  // Phoenix decorations draw icons next to names. Text alone is only a fallback
  // on some desktop surfaces, so provide both representations.
  return { text, color, icons: [{ svg, color }] };
}

function renderMember(ctx) {
  return settings.memberList ? rendered(ctx.userId) : null;
}

function renderHeader(ctx) {
  return settings.messageHeaders ? rendered(ctx.userId) : null;
}

function renderProfile(ctx) {
  return settings.profiles ? rendered(ctx.userId) : null;
}

// Inspect the actual gateway registry exposed by this Sunbird build.
// The public Phoenix API allows dynamic event-name lookup, but a build may omit
// individual handles. We enumerate what exists and probe known voice dispatches.
const gateway = phoenix.gateway;
const knownVoiceEvents = [
  // Phoenix JS gateway signals use camelCase, not native Discord dispatch names.
  "voiceStateUpdate",
  "voiceStateUpdateBatch",
  "passiveUpdateV2",
  "readySupplemental",
  "guildCreate",
  "guildDelete",
  "callCreate",
  "callDelete",
  // Compatibility probes for builds exposing native dispatch names.
  "VOICE_STATE_UPDATE",
  "VOICE_STATE_UPDATE_BATCH",
  "PASSIVE_UPDATE_V2",
  "READY_SUPPLEMENTAL",
];
let exposedGatewayNames = [];
try {
  exposedGatewayNames = Object.getOwnPropertyNames(gateway);
} catch (error) {
  log("warn", "Could not enumerate gateway properties:", String(error));
}
if (!exposedGatewayNames.length) {
  try { exposedGatewayNames = Object.keys(gateway); } catch (_) {}
}

const voiceLikeNames = exposedGatewayNames.filter((name) =>
  /voice|passive/i.test(name)
);
const candidateEvents = Array.from(new Set([
  ...voiceLikeNames,
  ...knownVoiceEvents,
]));
const availableEvents = candidateEvents.filter((name) => {
  try { return gateway[name] != null; } catch (_) { return false; }
});

log("info", "Gateway inspection — exposed properties:", exposedGatewayNames.length
  ? exposedGatewayNames.slice(0, 100).join(", ")
  : "(none enumerable)");
log("info", "Gateway inspection — voice-related properties:",
  voiceLikeNames.length ? voiceLikeNames.join(", ") : "(none found)");
log("info", "Gateway inspection — available JS voice signals:",
  availableEvents.length ? availableEvents.join(", ") : "(none available)");

let subscribedEvents = 0;
for (const eventName of availableEvents) {
  const signal = gateway[eventName];
  if (!signal) continue;

  try {
    phoenix.on(signal, (payload) => {
      if (!active) return;
      const payloadKeys = payload && typeof payload === "object"
        ? Object.keys(payload).slice(0, 40)
        : [];
      log("info", "Gateway event received:", eventName,
        "payload type:", Array.isArray(payload) ? "array" : typeof payload,
        "top-level keys:", payloadKeys.join(", ") || "(none)");
      if ((eventName === "passiveUpdateV2" || eventName === "PASSIVE_UPDATE_V2") && payload && typeof payload === "object") {
        const guildId = id(payload.guild_id);
        const updates = payload.updated_voice_states;
        if (Array.isArray(updates)) {
          for (const state of updates) {
            if (state && typeof state === "object") {
              parseVoiceState({ ...state, guild_id: state.guild_id ?? guildId });
            }
          }
        }
        const removed = payload.removed_voice_states;
        if (Array.isArray(removed)) {
          for (const entry of removed) {
            const userId = id(
              entry && typeof entry === "object"
                ? (entry.user_id ?? entry.userId ?? entry.id)
                : entry
            );
            if (userId) setState(userId, null);
          }
        }
        return;
      }
      if (eventName === "guildDelete" && payload && payload.unavailable !== true) {
        const guildId = id(payload.id ?? payload.guild_id);
        if (guildId) {
          for (const [userId, state] of states) if (state.guildId === guildId) setState(userId, null);
        }
        return;
      }
      if (eventName === "callDelete" && payload && payload.unavailable !== true) {
        const channelId = id(payload.channel_id ?? payload.channelId);
        if (channelId) {
          for (const [userId, state] of states) if (state.channelId === channelId) setState(userId, null);
        }
        return;
      }
      parseVoicePayload(payload);
    });
    subscribedEvents++;
    log("info", "Attached listener to gateway handle:", eventName);
  } catch (error) {
    log("warn", "Could not attach listener to", eventName, String(error));
  }
}

if (subscribedEvents === 0) {
  log("warn", "No incoming gateway signals are available to this plugin. "
    + "Check that the plugin has been granted the Gateway permission in Sunbird. "
    + "gateway.onSend is outgoing-only and cannot track other members.");
} else {
  log("info", "Voice-related gateway listeners attached:", subscribedEvents);
}

try {
  if (typeof phoenix.ui.addMemberDecoration === "function") {
    removeMember = phoenix.ui.addMemberDecoration({ priority: 0, render: renderMember });
    log("info", "Member-list decoration registered.");
  } else {
    log("warn", "phoenix.ui.addMemberDecoration is unavailable in this build.");
  }

  if (typeof phoenix.ui.addMessageHeaderDecoration === "function") {
    removeHeader = phoenix.ui.addMessageHeaderDecoration({ priority: 0, render: renderHeader });
    log("info", "Message-header decoration registered.");
  } else {
    log("warn", "phoenix.ui.addMessageHeaderDecoration is unavailable in this build.");
  }

  if (typeof phoenix.ui.addProfileSection === "function") {
    removeProfile = phoenix.ui.addProfileSection({
      title: "Voice status",
      priority: 0,
      render: renderProfile,
    });
    log("info", "Profile section registered.");
  } else {
    log("warn", "phoenix.ui.addProfileSection is unavailable in this build.");
  }
} catch (error) {
  log("error", "UI registration failed:", String(error));
}

phoenix.onUnload(() => {
  active = false;
  states.clear();
  try { removeMember?.(); } catch (_) {}
  try { removeHeader?.(); } catch (_) {}
  try { removeProfile?.(); } catch (_) {}
});

log("info", "Plugin initialized; Desktop gateway signal inspection completed.");
