/*
 * UserVoiceShow — Sunbird / Discord Phoenix plugin.
 * Built by Hyper_DetecTive.
 * Uses the public Phoenix plugin API documented in crates/runtime/phoenix.d.ts.
 * SPDX-License-Identifier: EUPL-1.2
 */
// @name UserVoiceShow
// @description Shows live voice, mute and deafen indicators beside users.
// @version 1.5.0
// @author Hyper_DetecTive
// @platform desktop
// @permissions gateway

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

function parseVoiceState(payload) {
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
    guildId: id(payload.guild_id ?? payload.guildId),
    muted: !!(payload.self_mute ?? payload.selfMute) || !!payload.mute,
    deafened: !!(payload.self_deaf ?? payload.selfDeaf) || !!payload.deaf,
  });
}

function parseVoicePayload(payload) {
  if (!active || payload == null) return;

  if (Array.isArray(payload)) {
    for (const item of payload) parseVoicePayload(item);
    return;
  }
  if (typeof payload !== "object") return;

  if (payload.user_id != null || payload.userId != null) {
    parseVoiceState(payload);
  }

  for (const key of ["voice_states", "voiceStates", "updated_voice_states", "voice_state_updates"]) {
    if (payload[key] != null) parseVoicePayload(payload[key]);
  }

  if (Array.isArray(payload.removed_voice_states)) {
    for (const removed of payload.removed_voice_states) {
      const userId = id(
        typeof removed === "object" && removed !== null
          ? (removed.user_id ?? removed.userId ?? removed.id)
          : removed
      );
      if (userId) setState(userId, null);
    }
  }
}

function rendered(userId) {
  const state = states.get(id(userId));
  if (!state) return null;

  let text = "🔊 In voice";
  let color = 0xFF23A55A;

  if (settings.muteState && state.deafened) {
    text = "🔕 Deafened";
    color = 0xFFF23F43;
  } else if (settings.muteState && state.muted) {
    text = "🔇 Muted";
    color = 0xFFF23F43;
  }

  return { text, color };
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

// Gateway handles use the exact Discord dispatch names. The public API's
// typed camelCase list does not include voice events, but its string index
// exposes registered events such as "VOICE_STATE_UPDATE".
const gatewayEvents = [
  "VOICE_STATE_UPDATE",
  "VOICE_STATE_UPDATE_BATCH",
  "PASSIVE_UPDATE_V2",
  "READY_SUPPLEMENTAL",
  "GUILD_CREATE",
];

let subscribedEvents = 0;
for (const eventName of gatewayEvents) {
  const signal = phoenix.gateway[eventName];
  if (!signal) continue;

  phoenix.on(signal, (payload) => {
    if (eventName === "PASSIVE_UPDATE_V2" && payload && typeof payload === "object") {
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

    parseVoicePayload(payload);
  });

  subscribedEvents++;
  log("info", "Subscribed to gateway event:", eventName);
}

if (subscribedEvents === 0) {
  log("error", "No supported voice-state gateway events are available in this Phoenix build.");
} else {
  log("info", "Voice-state gateway subscriptions active:", subscribedEvents);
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

log("info", "Plugin initialized using the documented Phoenix API.");
