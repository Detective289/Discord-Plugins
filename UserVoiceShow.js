/*
 * UserVoiceShow — Sunbird / Discord Phoenix plugin.
 * Built by Hyper_DetecTive.
 * Derived from Sunbird's voice-indicator implementation.
 * Licensed under EUPL-1.2; see LICENSE-EUPL-1.2.txt.
 */
// @description Shows voice, mute and deafen indicators beside users.
// @version 1.3.0
// @author Hyper_DetecTive
// @platform windows
// @permissions gateway

"use strict";

const settings = phoenix.settings.define({
  memberList: {
    type: "switch",
    title: "Show in member list",
    description: "Show voice status beside names in server and DM member lists.",
    default: true,
  },
  messageHeaders: {
    type: "switch",
    title: "Show in message headers",
    description: "Show voice status beside message authors.",
    default: true,
  },
  profiles: {
    type: "switch",
    title: "Show in profiles",
    description: "Show voice status in user profile popouts.",
    default: true,
  },
  muteState: {
    type: "switch",
    title: "Show mute and deafen state",
    default: true,
  },
});

const voiceStates = new Map();
let memberDecoration;
let messageDecoration;
let profileSection;
let active = true;
let voiceEventName;

function log(level, ...args) {
  try { phoenix.log[level]("[UserVoiceShow]", ...args); } catch (_) {}
}

function asId(value) {
  return value == null || value === "" ? null : String(value);
}

function invalidate(userId) {
  const id = asId(userId);
  if (!id) return;
  try { memberDecoration?.update?.(id); } catch (_) {}
  try { messageDecoration?.update?.(id); } catch (_) {}
  try { profileSection?.update?.(id); } catch (_) {}
}

function updateState(userId, next) {
  const id = asId(userId);
  if (!id) return;
  const old = voiceStates.get(id);
  if (!next || !next.channelId) {
    if (voiceStates.delete(id)) invalidate(id);
    return;
  }
  if (
    !old ||
    old.channelId !== next.channelId ||
    old.guildId !== next.guildId ||
    old.muted !== next.muted ||
    old.deafened !== next.deafened
  ) {
    voiceStates.set(id, next);
    invalidate(id);
  }
}

function parseVoiceState(state, inheritedGuildId) {
  if (!state || typeof state !== "object") return;
  const userId = asId(state.user_id ?? state.userId);
  if (!userId) return;

  const channelId = asId(state.channel_id ?? state.channelId);
  if (!channelId) {
    updateState(userId, null);
    return;
  }

  updateState(userId, {
    channelId,
    guildId: asId(state.guild_id ?? state.guildId ?? inheritedGuildId),
    muted: !!(state.self_mute ?? state.selfMute) || !!state.mute,
    deafened: !!(state.self_deaf ?? state.selfDeaf) || !!state.deaf,
  });
}

function walkPayload(value, inheritedGuildId) {
  if (!active || value == null) return;

  if (Array.isArray(value)) {
    for (const entry of value) walkPayload(entry, inheritedGuildId);
    return;
  }
  if (typeof value !== "object") return;

  const guildId = asId(value.guild_id ?? value.guildId ?? value.id) ?? inheritedGuildId;

  if (value.user_id != null || value.userId != null) {
    parseVoiceState(value, guildId);
  }

  for (const key of ["voice_states", "voiceStates", "updated_voice_states"]) {
    if (value[key] != null) walkPayload(value[key], guildId);
  }

  if (Array.isArray(value.removed_voice_states)) {
    for (const removed of value.removed_voice_states) {
      const id = asId(
        typeof removed === "object" && removed !== null
          ? (removed.user_id ?? removed.userId ?? removed.id)
          : removed
      );
      if (id) {
        const current = voiceStates.get(id);
        if (!guildId || (current && current.guildId === guildId)) updateState(id, null);
      }
    }
  }

  if (Array.isArray(value.guilds)) walkPayload(value.guilds, null);
}

function clearGuild(guildId) {
  const id = asId(guildId);
  if (!id) return;
  for (const [userId, state] of voiceStates) {
    if (state.guildId === id) updateState(userId, null);
  }
}

function indicator(userId) {
  const state = voiceStates.get(asId(userId));
  if (!state) return null;

  let symbol = "🔊";
  let label = "In voice";
  let color = 0xFF23A55A;

  if (settings.muteState && state.deafened) {
    symbol = "🔕";
    label = "Deafened";
    color = 0xFFF23F43;
  } else if (settings.muteState && state.muted) {
    symbol = "🔇";
    label = "Muted";
    color = 0xFFF23F43;
  }

  return { text: symbol + " " + label, color };
}

function renderMember(ctx) {
  return settings.memberList ? indicator(ctx?.userId) : null;
}

function renderMessage(ctx) {
  return settings.messageHeaders ? indicator(ctx?.userId) : null;
}

function renderProfile(ctx) {
  return settings.profiles ? indicator(ctx?.userId) : null;
}

function normalizeEventName(name) {
  return String(name).replace(/[^a-z]/gi, "").toLowerCase();
}

function findGatewayEvent(wanted) {
  const target = normalizeEventName(wanted);
  for (const key of Object.keys(phoenix.gateway)) {
    if (normalizeEventName(key) === target) return { key, signal: phoenix.gateway[key] };
  }
  return null;
}

function listen(eventName, callback, required = false) {
  const found = findGatewayEvent(eventName);
  if (!found || !found.signal) {
    if (required) log("error", "Gateway event not found:", eventName, "Available events:", Object.keys(phoenix.gateway));
    return false;
  }
  try {
    phoenix.on(found.signal, callback);
    log("info", "Listening to gateway event:", found.key);
    return true;
  } catch (error) {
    log("error", "Could not listen to", found.key, String(error));
    return false;
  }
}

try {
  if (typeof phoenix.ui.addMemberDecoration === "function") {
    memberDecoration = phoenix.ui.addMemberDecoration({
      priority: 0,
      render: renderMember,
    });
    log("info", "Member-list indicator registered.");
  } else {
    log("warn", "This Phoenix build does not support member decorations.");
  }

  if (typeof phoenix.ui.addMessageHeaderDecoration === "function") {
    messageDecoration = phoenix.ui.addMessageHeaderDecoration({
      priority: 0,
      render: renderMessage,
    });
    log("info", "Message-header indicator registered.");
  } else {
    log("warn", "This Phoenix build does not support message-header decorations.");
  }

  if (typeof phoenix.ui.addProfileSection === "function") {
    profileSection = phoenix.ui.addProfileSection({
      title: "Voice status",
      priority: 0,
      render: renderProfile,
    });
    log("info", "Profile indicator registered.");
  } else {
    log("warn", "This Phoenix build does not support profile sections.");
  }
} catch (error) {
  log("error", "UI registration failed:", String(error));
}

const voiceHookReady = listen("VOICE_STATE_UPDATE", payload => walkPayload(payload, null), true);
listen("VOICE_STATE_UPDATE_BATCH", payload => walkPayload(payload, null));
listen("READY_SUPPLEMENTAL", payload => {
  for (const [userId, state] of voiceStates) {
    if (state.guildId) updateState(userId, null);
  }
  walkPayload(payload, null);
});
listen("GUILD_CREATE", payload => walkPayload(payload, payload?.id ?? null));
listen("GUILD_DELETE", payload => {
  if (payload?.unavailable !== true) clearGuild(payload?.id);
});
listen("PASSIVE_UPDATE_V2", payload => walkPayload(payload, payload?.guild_id ?? null));
listen("CALL_CREATE", payload => walkPayload(payload, null));
listen("CALL_DELETE", payload => {
  const channelId = asId(payload?.channel_id ?? payload?.channelId);
  if (!channelId) return;
  for (const [userId, state] of voiceStates) {
    if (state.channelId === channelId) updateState(userId, null);
  }
});

phoenix.onUnload(() => {
  active = false;
  voiceStates.clear();
  try { memberDecoration?.(); } catch (_) {}
  try { messageDecoration?.(); } catch (_) {}
  try { profileSection?.(); } catch (_) {}
});

log("info", voiceHookReady
  ? "Started. Join or leave a voice channel to test indicators."
  : "Started without the voice-state gateway event; indicators cannot update on this Phoenix build.");
