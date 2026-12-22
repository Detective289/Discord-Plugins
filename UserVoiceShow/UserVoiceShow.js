// @name UserVoiceShow
// @description Shows mutual-server voice indicators and detailed shared voice status in Desktop profiles.
// @version 1.12.0
// @author Hyper_DetecTive
// @platform desktop
// @permissions gateway

/*
 * UserVoiceShow — Sunbird / Discord Phoenix Desktop plugin.
 * Built by Hyper_DetecTive.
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
    description: "Show voice status in the profile's main tab.",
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
const guildNames = new Map();
const channelNames = new Map();
const userNames = new Map();
let removeMember;
let removeHeader;
let removeProfile;
let active = true;
const loggedErrors = new Set();
const receivedEvents = new Set();
const renderedSurfaces = new Set();
let trackedStateLogged = false;

function log(level, ...args) {
  try {
    const fn = phoenix.log && phoenix.log[level];
    if (typeof fn === "function") fn.call(phoenix.log, "[UserVoiceShow]", ...args);
  } catch (_) {}
}

function logErrorOnce(key, ...args) {
  if (loggedErrors.has(key)) return;
  loggedErrors.add(key);
  log("error", ...args);
}

function id(value) {
  return value == null || value === "" ? null : String(value);
}

function redraw(userId) {
  const user = id(userId);
  if (!user) return;
  try { removeMember?.update?.(user); } catch (error) {
    logErrorOnce("member-update", "Member-list refresh failed:", String(error));
  }
  try { removeHeader?.update?.(user); } catch (error) {
    logErrorOnce("header-update", "Message-header refresh failed:", String(error));
  }
  try { removeProfile?.update?.(user); } catch (error) {
    logErrorOnce("profile-update", "Profile refresh failed:", String(error));
  }
}

function refreshAll() {
  for (const userId of states.keys()) redraw(userId);
}

function cacheGuildMetadata(payload, inheritedGuildId = null) {
  if (!payload || typeof payload !== "object") return;
  if (Array.isArray(payload)) {
    for (const item of payload) cacheGuildMetadata(item, inheritedGuildId);
    return;
  }

  const guildId = id(payload.guild_id ?? payload.guildId) ??
    (Array.isArray(payload.channels) ? id(payload.id) : null) ??
    inheritedGuildId;

  if (guildId && typeof payload.name === "string" && payload.name) {
    guildNames.set(guildId, payload.name);
  }

  if (guildId && Array.isArray(payload.channels)) {
    for (const channel of payload.channels) {
      if (channel && channel.id != null && typeof channel.name === "string") {
        channelNames.set(guildId + ":" + String(channel.id), channel.name);
      }
    }
  }

  if (payload.guilds != null) {
    if (Array.isArray(payload.guilds)) cacheGuildMetadata(payload.guilds, null);
    else if (typeof payload.guilds === "object") {
      for (const [guildId, guild] of Object.entries(payload.guilds)) {
        cacheGuildMetadata(guild, guildId);
      }
    }
  }
  if (payload.guild != null) cacheGuildMetadata(payload.guild, guildId);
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
    previous.deafened !== next.deafened ||
    previous.displayName !== next.displayName
  ) {
    states.set(user, next);
    redraw(user);
  }
}

function parseVoiceState(payload, inheritedGuildId = null, fallbackUserId = null) {
  if (!payload || typeof payload !== "object") return;

  const userId = id(
    payload.user_id ?? payload.userId ??
    (payload.user && (payload.user.id ?? payload.user.user_id)) ??
    fallbackUserId
  );
  if (!userId) return;

  const member = payload.member && typeof payload.member === "object" ? payload.member : null;
  const user = payload.user && typeof payload.user === "object"
    ? payload.user
    : (member && member.user && typeof member.user === "object" ? member.user : null);
  const displayName = id(member && member.nick) ??
    id(user && (user.global_name ?? user.username)) ??
    id(payload.username);
  if (displayName) userNames.set(userId, displayName);

  const channelId = id(payload.channel_id ?? payload.channelId);
  const guildId = id(payload.guild_id ?? payload.guildId) ?? inheritedGuildId;
  // Only guild voice states are shown: group calls and other non-server calls are excluded.
  if (!channelId || !guildId) {
    setState(userId, null);
    return;
  }

  setState(userId, {
    channelId,
    guildId,
    displayName: displayName ?? userNames.get(userId) ?? null,
    muted: !!(payload.self_mute ?? payload.selfMute) || !!payload.mute,
    deafened: !!(payload.self_deaf ?? payload.selfDeaf) || !!payload.deaf,
  });
}

function parseVoiceCollection(collection, guildId) {
  if (collection == null) return;
  if (Array.isArray(collection)) {
    for (const state of collection) parseVoicePayload(state, guildId);
    return;
  }
  if (typeof collection !== "object") return;

  if (
    collection.user_id != null || collection.userId != null ||
    collection.user != null || collection.channel_id != null ||
    collection.channelId != null
  ) {
    parseVoiceState(collection, guildId);
    return;
  }

  // Some gateway snapshots represent voice states as an object keyed by user ID.
  for (const [userId, state] of Object.entries(collection)) {
    if (state && typeof state === "object") parseVoiceState(state, guildId, userId);
  }
}

function removeVoiceStates(collection) {
  if (!Array.isArray(collection)) return;
  for (const entry of collection) {
    const userId = id(
      entry && typeof entry === "object"
        ? (entry.user_id ?? entry.userId ?? entry.id ?? (entry.user && entry.user.id))
        : entry
    );
    if (userId) setState(userId, null);
  }
}

function parseVoicePayload(payload, inheritedGuildId = null) {
  if (!active || payload == null) return;
  if (Array.isArray(payload)) {
    for (const item of payload) parseVoicePayload(item, inheritedGuildId);
    return;
  }
  if (typeof payload !== "object") return;

  const guildId = id(payload.guild_id ?? payload.guildId) ??
    (payload.voice_states != null ? id(payload.id) : null) ??
    inheritedGuildId;

  if (
    payload.user_id != null || payload.userId != null ||
    (payload.user != null && (payload.channel_id != null || payload.channelId != null))
  ) {
    parseVoiceState(payload, guildId);
  }

  for (const key of [
    "voice_states",
    "voiceStates",
    "updated_voice_states",
    "updatedVoiceStates",
    "voice_state_updates",
    "voiceStateUpdates",
  ]) {
    if (payload[key] != null) parseVoiceCollection(payload[key], guildId);
  }

  if (payload.guilds != null) parseVoicePayload(payload.guilds, null);
  removeVoiceStates(payload.removed_voice_states ?? payload.removedVoiceStates);
}

const VOICE_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#FFFFFF" d="M3 9v6h4l5 5V4L7 9H3zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zm-2.5-8.8v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/></svg>';
const MUTED_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#FFFFFF" d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.93V21h2v-3.07A7 7 0 0 0 19 11h-2zM3.3 4.7l1.4-1.4 16 16-1.4 1.4z"/></svg>';
const DEAFENED_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#FFFFFF" d="M12 2a9 9 0 0 0-9 9v7a3 3 0 0 0 3 3h3v-8H5v-2a7 7 0 0 1 14 0v2h-4v8h3a3 3 0 0 0 3-3v-7a9 9 0 0 0-9-9zM3.3 4.7l1.4-1.4 16 16-1.4 1.4z"/></svg>';

function rendered(userId) {
  const state = states.get(id(userId));
  if (!state) return null;

  const muted = !!settings.muteState && state.muted;
  const deafened = !!settings.muteState && state.deafened;
  const icons = [];
  if (deafened) icons.push({ svg: DEAFENED_ICON, color: 0xFFF23F43 });
  else if (muted) icons.push({ svg: MUTED_ICON, color: 0xFFF23F43 });
  else icons.push({ svg: VOICE_ICON, color: 0xFF23A55A });

  const details = ["In voice"];
  if (muted) details.push("Muted");
  if (deafened) details.push("Deafened");
  return {
    text: details.join(" · "),
    color: muted || deafened ? 0xFFF23F43 : 0xFF23A55A,
    icons,
  };
}

function safeRender(surface, callback, ctx) {
  try {
    return callback(ctx);
  } catch (error) {
    logErrorOnce("render-" + surface, surface + " indicator render failed:", String(error));
    return null;
  }
}

function renderMember(ctx) {
  const result = settings.memberList ? safeRender("member-list", rendered, ctx && ctx.userId) : null;
  if (result && !renderedSurfaces.has("member-list")) {
    renderedSurfaces.add("member-list");
    log("info", "Member-list render confirmed for a tracked voice user.");
  }
  return result;
}

function renderHeader(ctx) {
  const result = settings.messageHeaders ? safeRender("message-header", rendered, ctx && ctx.userId) : null;
  if (result && !renderedSurfaces.has("message-header")) {
    renderedSurfaces.add("message-header");
    log("info", "Message-header render confirmed for a tracked voice user.");
  }
  return result;
}

function renderProfile(ctx) {
  // ProfileContext.userId is optional when Discord has no user attached to the profile.
  const result = settings.profiles
    ? safeRender("profile", (userId) => {
        const targetId = id(userId);
        const state = targetId && states.get(targetId);
        if (!state || !state.guildId) return null;

        const channelName = channelNames.get(state.guildId + ":" + state.channelId) || "Unknown voice channel";
        const guildName = guildNames.get(state.guildId) || "Unknown server";
        const others = [];
        for (const [otherId, otherState] of states) {
          if (
            otherId !== targetId &&
            otherState.guildId === state.guildId &&
            otherState.channelId === state.channelId
          ) {
            others.push(otherState.displayName || userNames.get(otherId) || ("User " + otherId.slice(-4)));
          }
        }

        const status = [];
        if (settings.muteState && state.muted) status.push("Muted");
        if (settings.muteState && state.deafened) status.push("Deafened");
        const lines = [
          "Voice channel: " + channelName,
          "Server: " + guildName,
          others.length ? "With: " + others.join(", ") : "With: No other tracked members",
        ];
        if (status.length) lines.push("Status: " + status.join(" · "));
        return { text: lines.join("\n"), color: status.length ? 0xFFF23F43 : 0xFF23A55A };
      }, ctx && ctx.userId)
    : null;
  if (result && !renderedSurfaces.has("profile")) {
    renderedSurfaces.add("profile");
    log("info", "Profile render confirmed for a tracked voice user.");
  }
  return result;
}

const gateway = phoenix.gateway;
const knownVoiceEvents = [
  "voiceStateUpdate",
  "voiceStateUpdateBatch",
  "passiveUpdateV2",
  "readySupplemental",
  "guildCreate",
  "guildDelete",
  "callCreate",
  "callDelete",
  "VOICE_STATE_UPDATE",
  "VOICE_STATE_UPDATE_BATCH",
  "PASSIVE_UPDATE_V2",
  "READY_SUPPLEMENTAL",
];

let exposedGatewayNames = [];
try {
  exposedGatewayNames = Object.getOwnPropertyNames(gateway);
} catch (error) {
  log("warn", "Could not inspect gateway event handles:", String(error));
}
if (!exposedGatewayNames.length) {
  try { exposedGatewayNames = Object.keys(gateway); } catch (_) {}
}

const voiceLikeNames = exposedGatewayNames.filter((name) => /voice|passive/i.test(name));
const candidateEvents = Array.from(new Set([...voiceLikeNames, ...knownVoiceEvents]));
const availableEvents = candidateEvents.filter((name) => {
  try { return gateway[name] != null; } catch (_) { return false; }
});

if (!availableEvents.length) {
  log("error", "No incoming voice gateway events are available. Grant the Gateway permission and reload the plugin.");
}

let subscribedEvents = 0;
for (const eventName of availableEvents) {
  const signal = gateway[eventName];
  if (!signal) continue;

  try {
    phoenix.on(signal, (payload) => {
      if (!active) return;
      try {
        if (eventName === "guildCreate" || eventName === "readySupplemental") {
          cacheGuildMetadata(payload);
          for (const [userId, state] of states) {
            if (state.guildId && guildNames.has(state.guildId)) redraw(userId);
          }
        }

        if (eventName === "guildDelete" && payload && payload.unavailable !== true) {
          const guildId = id(payload.id ?? payload.guild_id);
          if (guildId) {
            for (const [userId, state] of states) {
              if (state.guildId === guildId) setState(userId, null);
            }
            guildNames.delete(guildId);
            for (const key of channelNames.keys()) {
              if (key.startsWith(guildId + ":")) channelNames.delete(key);
            }
          }
          return;
        }

        if (eventName === "callDelete" && payload && payload.unavailable !== true) {
          const channelId = id(payload.channel_id ?? payload.channelId);
          if (channelId) {
            for (const [userId, state] of states) {
              if (state.channelId === channelId) setState(userId, null);
            }
          }
          return;
        }

        // Log only the first delivery for each relevant signal; never spam per event.
        if (!receivedEvents.has(eventName)) {
          receivedEvents.add(eventName);
          const keys = payload && typeof payload === "object" ? Object.keys(payload).slice(0, 16) : [];
          log("info", "Gateway event received:", eventName, keys.length ? "payload keys: " + keys.join(", ") : "(non-object payload)");
        }

        // Includes voice_states AND updated_voice_states on passiveUpdateV2.
        // Do not special-case-and-return: snapshots and deltas can coexist.
        const beforeCount = states.size;
        parseVoicePayload(payload);
        if (!trackedStateLogged && states.size > 0) {
          trackedStateLogged = true;
          log("info", "Voice state data received; currently tracking", states.size, "connected user(s).");
        } else if (!trackedStateLogged && states.size === 0 && beforeCount > 0) {
          log("info", "Voice state update processed; no connected users remain.");
        }
      } catch (error) {
        logErrorOnce("gateway-handler-" + eventName,
          "Could not process", eventName, "gateway data:", String(error));
      }
    });
    subscribedEvents++;
  } catch (error) {
    log("error", "Could not subscribe to gateway event", eventName + ":", String(error));
  }
}

if (subscribedEvents > 0) {
  log("info", "Connected to", subscribedEvents, "incoming gateway event(s).");
}

function registerSurface(name, register) {
  try {
    const handle = register();
    if (typeof handle !== "function") {
      log("warn", name + " registration returned no removable handle.");
      return null;
    }
    log("info", name + " enabled.");
    return handle;
  } catch (error) {
    log("error", name + " registration failed:", String(error));
    return null;
  }
}

if (typeof phoenix.ui.addMemberDecoration === "function") {
  removeMember = registerSurface("Member-list indicator", () =>
    phoenix.ui.addMemberDecoration({ priority: 0, render: renderMember }));
} else {
  log("error", "Member-list indicator is not supported by this Phoenix build.");
}

if (typeof phoenix.ui.addMessageHeaderDecoration === "function") {
  removeHeader = registerSurface("Message-header indicator", () =>
    phoenix.ui.addMessageHeaderDecoration({ priority: 0, render: renderHeader }));
} else {
  log("warn", "Message-header indicators are not supported by this Phoenix build.");
}

if (typeof phoenix.ui.addProfileSection === "function") {
  removeProfile = registerSurface("Profile voice status", () =>
    phoenix.ui.addProfileSection({
      title: "Voice status",
      priority: 0,
      render: renderProfile,
    }));
} else {
  log("warn", "Profile sections are not supported by this Phoenix build.");
}

phoenix.onUnload(() => {
  active = false;
  states.clear();
  guildNames.clear();
  channelNames.clear();
  userNames.clear();
  try { removeMember?.(); } catch (error) { log("warn", "Could not remove member-list indicator:", String(error)); }
  try { removeHeader?.(); } catch (error) { log("warn", "Could not remove message-header indicator:", String(error)); }
  try { removeProfile?.(); } catch (error) { log("warn", "Could not remove profile section:", String(error)); }
  log("info", "Plugin unloaded.");
});

log("info", "Plugin loaded successfully (Desktop).");
