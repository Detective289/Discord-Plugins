// @name UserVoiceShow
// @description Shows live voice indicators and a user context-menu voice information sheet.
// @version 1.16.0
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
    description: "Show a voice indicator beside connected members.",
    default: true,
    onChange: refreshAll,
  },
  messageHeaders: {
    type: "switch",
    title: "Show in message headers",
    description: "Show a voice indicator beside message authors.",
    default: true,
    onChange: refreshAll,
  },
  profiles: {
    type: "switch",
    title: "Show profile voice details",
    description: "Show a live Voice status tab on user profiles.",
    default: true,
    onChange: refreshAll,
  },
  muteState: {
    type: "switch",
    title: "Show mute and deafen state",
    default: true,
    onChange: refreshAll,
  },
});

const voiceStates = new Map();
const guildNames = new Map();
const channelNames = new Map();
const userNames = new Map();
const loggedErrors = new Set();
const receivedEvents = new Set();
const confirmedRenders = new Set();
let removeMember = null;
let removeHeader = null;
let removeProfileTab = null;
let removeVoiceMenu = null;
let active = true;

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

function asId(value) {
  return value == null || value === "" ? null : String(value);
}

function redraw(userId) {
  const target = asId(userId);
  if (!target) return;
  try { removeMember && removeMember.update && removeMember.update(target); }
  catch (error) { logErrorOnce("member-update", "Member indicator refresh failed:", String(error)); }
  try { removeHeader && removeHeader.update && removeHeader.update(target); }
  catch (error) { logErrorOnce("header-update", "Message-header refresh failed:", String(error)); }
  try { removeProfileTab && removeProfileTab.update && removeProfileTab.update(target); }
  catch (error) { logErrorOnce("profile-update", "Profile voice tab refresh failed:", String(error)); }
}

function refreshAll() {
  const ids = new Set([...voiceStates.keys()]);
  for (const userId of ids) redraw(userId);
}

function cacheGuildMetadata(payload, inheritedGuildId) {
  if (!payload || typeof payload !== "object") return;

  if (Array.isArray(payload)) {
    for (const item of payload) cacheGuildMetadata(item, inheritedGuildId);
    return;
  }

  const guildId =
    asId(payload.guild_id ?? payload.guildId) ??
    (payload.channels != null ? asId(payload.id) : null) ??
    inheritedGuildId ??
    null;

  if (guildId && typeof payload.name === "string" && payload.name.trim()) {
    guildNames.set(guildId, payload.name);
  }

  if (guildId && Array.isArray(payload.channels)) {
    for (const channel of payload.channels) {
      if (channel && channel.id != null && typeof channel.name === "string") {
        channelNames.set(guildId + ":" + String(channel.id), channel.name);
      }
    }
  }

  if (payload.guilds && typeof payload.guilds === "object") {
    if (Array.isArray(payload.guilds)) {
      cacheGuildMetadata(payload.guilds, null);
    } else {
      for (const [key, guild] of Object.entries(payload.guilds)) {
        cacheGuildMetadata(guild, key);
      }
    }
  }

  if (payload.guild && typeof payload.guild === "object") {
    cacheGuildMetadata(payload.guild, guildId);
  }
}

function updateState(userId, nextState) {
  const target = asId(userId);
  if (!target) return;

  const previous = voiceStates.get(target);
  if (!nextState || !nextState.channelId || !nextState.guildId) {
    if (voiceStates.delete(target)) redraw(target);
    return;
  }

  const changed = !previous ||
    previous.channelId !== nextState.channelId ||
    previous.guildId !== nextState.guildId ||
    previous.muted !== nextState.muted ||
    previous.deafened !== nextState.deafened ||
    previous.displayName !== nextState.displayName;

  if (changed) {
    voiceStates.set(target, nextState);
    redraw(target);
  }
}

function parseVoiceState(payload, inheritedGuildId, fallbackUserId) {
  if (!payload || typeof payload !== "object") return;

  const user = payload.user && typeof payload.user === "object"
    ? payload.user
    : (payload.member && payload.member.user && typeof payload.member.user === "object"
      ? payload.member.user
      : null);

  const target = asId(
    payload.user_id ??
    payload.userId ??
    (user && user.id) ??
    fallbackUserId
  );
  if (!target) return;

  const member = payload.member && typeof payload.member === "object"
    ? payload.member
    : null;
  const displayName =
    asId(member && member.nick) ??
    asId(user && (user.global_name || user.username)) ??
    asId(payload.username);

  if (displayName) userNames.set(target, displayName);

  const channelId = asId(payload.channel_id ?? payload.channelId);
  const guildId = asId(payload.guild_id ?? payload.guildId) ?? inheritedGuildId ?? null;

  // Only server voice states are represented. A null channel/guild removes stale state.
  if (!channelId || !guildId) {
    updateState(target, null);
    return;
  }

  updateState(target, {
    channelId,
    guildId,
    displayName: displayName || userNames.get(target) || null,
    muted: payload.self_mute === true || payload.mute === true,
    deafened: payload.self_deaf === true || payload.deaf === true,
  });
}

function parseVoiceCollection(collection, guildId) {
  if (collection == null) return;

  if (Array.isArray(collection)) {
    for (const entry of collection) parseVoicePayload(entry, guildId);
    return;
  }

  if (typeof collection !== "object") return;

  if (
    collection.user_id != null ||
    collection.userId != null ||
    collection.user != null ||
    collection.channel_id != null ||
    collection.channelId != null
  ) {
    parseVoiceState(collection, guildId, null);
    return;
  }

  // Some snapshots are keyed by user id rather than being arrays.
  for (const [userId, entry] of Object.entries(collection)) {
    if (entry && typeof entry === "object") parseVoiceState(entry, guildId, userId);
  }
}

function removeVoiceStates(collection, guildId) {
  if (!Array.isArray(collection)) return;
  for (const entry of collection) {
    const target = asId(
      entry && typeof entry === "object"
        ? (entry.user_id ?? entry.userId ?? entry.id ?? (entry.user && entry.user.id))
        : entry
    );
    if (!target) continue;
    const existing = voiceStates.get(target);
    if (!guildId || (existing && existing.guildId === guildId)) {
      updateState(target, null);
    }
  }
}

function parseVoicePayload(payload, inheritedGuildId) {
  if (!active || payload == null) return;

  if (Array.isArray(payload)) {
    for (const item of payload) parseVoicePayload(item, inheritedGuildId);
    return;
  }
  if (typeof payload !== "object") return;

  const guildId =
    asId(payload.guild_id ?? payload.guildId) ??
    (payload.voice_states != null ? asId(payload.id) : null) ??
    inheritedGuildId ??
    null;

  if (
    payload.user_id != null ||
    payload.userId != null ||
    (payload.user != null && (payload.channel_id != null || payload.channelId != null))
  ) {
    parseVoiceState(payload, guildId, null);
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

  // PASSIVE_UPDATE_V2 carries removals as user IDs scoped to its guild_id.
  if (payload.removed_voice_states != null || payload.removedVoiceStates != null) {
    removeVoiceStates(
      payload.removed_voice_states ?? payload.removedVoiceStates,
      guildId
    );
  }

  if (payload.guilds != null) parseVoicePayload(payload.guilds, null);
}

const SPEAKER_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#FFFFFF" d="M3 9v6h4l5 5V4L7 9H3zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zm-2.5-8.8v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/></svg>';
const MUTED_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#FFFFFF" d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.93V21h2v-3.07A7 7 0 0 0 19 11h-2zM3.3 4.7l1.4-1.4 16 16-1.4 1.4z"/></svg>';
const DEAFENED_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#FFFFFF" d="M12 2a9 9 0 0 0-9 9v7a3 3 0 0 0 3 3h3v-8H5v-2a7 7 0 0 1 14 0v2h-4v8h3a3 3 0 0 0 3-3v-7a9 9 0 0 0-9-9zM3.3 4.7l1.4-1.4 16 16-1.4 1.4z"/></svg>';

function renderIndicator(userId) {
  const state = voiceStates.get(asId(userId));
  if (!state) return null;

  const muted = settings.muteState && state.muted;
  const deafened = settings.muteState && state.deafened;
  const icon = deafened
    ? DEAFENED_ICON
    : muted
      ? MUTED_ICON
      : SPEAKER_ICON;

  return {
    text: deafened ? "Deafened" : muted ? "Muted" : "In voice",
    color: muted || deafened ? 0xFFF23F43 : 0xFF23A55A,
    icons: [{
      svg: icon,
      color: muted || deafened ? 0xFFF23F43 : 0xFF23A55A,
    }],
  };
}

function renderMember(ctx) {
  if (!settings.memberList || !ctx || !ctx.userId) return null;
  const result = renderIndicator(ctx.userId);
  if (result && !confirmedRenders.has("member")) {
    confirmedRenders.add("member");
    log("info", "Member-list indicator render confirmed.");
  }
  return result;
}

function renderHeader(ctx) {
  if (!settings.messageHeaders || !ctx || !ctx.userId) return null;
  const result = renderIndicator(ctx.userId);
  if (result && !confirmedRenders.has("header")) {
    confirmedRenders.add("header");
    log("info", "Message-header indicator render confirmed.");
  }
  return result;
}

function voiceInfoText(userId) {
  const target = asId(userId);
  const state = target ? voiceStates.get(target) : null;
  if (!state) return "This member is no longer in a tracked server voice channel.";

  const channelName =
    channelNames.get(state.guildId + ":" + state.channelId) ||
    "Voice channel (" + state.channelId.slice(-4) + ")";
  const serverName =
    guildNames.get(state.guildId) ||
    "Server (" + state.guildId.slice(-4) + ")";

  const members = [];
  for (const [memberId, memberState] of voiceStates) {
    if (memberState.guildId !== state.guildId || memberState.channelId !== state.channelId) continue;
    const name =
      memberState.displayName ||
      userNames.get(memberId) ||
      ("User " + memberId.slice(-4));
    const flags = [];
    if (settings.muteState && memberState.muted) flags.push("Muted");
    if (settings.muteState && memberState.deafened) flags.push("Deafened");
    members.push(name + (flags.length ? " — " + flags.join(", ") : ""));
  }

  members.sort((a, b) => a.localeCompare(b));
  return [
    "Server: " + serverName,
    "Voice channel: " + channelName,
    "",
    "People in this voice channel (" + members.length + "):",
    members.length ? members.map((name) => "• " + name).join("\n") : "No tracked members found.",
  ].join("\n");
}

function openVoiceInfo(ctx) {
  const userId = asId(ctx && (ctx.userId ?? ctx.id));
  if (!userId) return;
  try {
    if (typeof phoenix.ui.showSheet !== "function") {
      logErrorOnce("voice-sheet-unavailable", "This Sunbird build does not expose the voice information sheet API.");
      return;
    }

    // Opening the channel uses Discord's supported desktop deep link. It navigates
    // to the voice channel; it does not force a voice connection or bypass Discord's UI.
    const state = voiceStates.get(userId);
    const options = state
      ? ["Open voice channel", "Close"]
      : ["Close"];

    phoenix.ui.showSheet({
      title: "Voice channel information",
      text: voiceInfoText(userId),
      options,
    }).then((choice) => {
      if (choice !== 0 || !state) return;

      const latest = voiceStates.get(userId);
      if (!latest) {
        phoenix.ui.toast("This member has left the voice channel.");
        return;
      }
      if (typeof phoenix.ui.openUrl !== "function") {
        logErrorOnce("voice-open-url-unavailable", "This Sunbird build does not expose desktop deep-link navigation.");
        return;
      }

      try {
        phoenix.ui.openUrl("discord://-/channels/" + latest.guildId + "/" + latest.channelId);
      } catch (error) {
        logErrorOnce("voice-open-channel", "Could not open the voice channel:", String(error));
      }
    }).catch((error) => {
      logErrorOnce("voice-sheet-result", "Voice information sheet failed:", String(error));
    });
  } catch (error) {
    logErrorOnce("voice-sheet-open", "Could not open voice information:", String(error));
  }
}

function profileBlocks(ctx) {
  if (!settings.profiles || !ctx || !ctx.userId) return [];
  const target = asId(ctx.userId);
  if (!target) return [];

  const state = voiceStates.get(target);
  if (!state) {
    return [{
      type: "text",
      title: "Voice status",
      text: "Not currently in a tracked server voice channel.",
    }];
  }

  const channelName =
    channelNames.get(state.guildId + ":" + state.channelId) ||
    "Voice channel (" + state.channelId.slice(-4) + ")";
  const serverName =
    guildNames.get(state.guildId) ||
    "Server (" + state.guildId.slice(-4) + ")";

  const others = [];
  for (const [otherId, otherState] of voiceStates) {
    if (
      otherId !== target &&
      otherState.guildId === state.guildId &&
      otherState.channelId === state.channelId
    ) {
      others.push(
        otherState.displayName ||
        userNames.get(otherId) ||
        ("User " + otherId.slice(-4))
      );
    }
  }

  const status = [];
  if (settings.muteState && state.muted) status.push("Muted");
  if (settings.muteState && state.deafened) status.push("Deafened");

  const blocks = [
    { type: "text", title: "Voice channel", text: channelName },
    { type: "text", title: "Server", text: serverName },
    {
      type: "text",
      title: "Also in this channel",
      text: others.length ? others.join("\n") : "No other tracked members.",
    },
  ];
  if (status.length) {
    blocks.push({ type: "text", title: "Voice state", text: status.join(" · ") });
  }

  if (!confirmedRenders.has("profile")) {
    confirmedRenders.add("profile");
    log("info", "Profile voice tab render confirmed.");
  }
  return blocks;
}

const gateway = phoenix.gateway;
const knownEvents = [
  "voiceStateUpdate",
  "voiceStateUpdateBatch",
  "passiveUpdateV2",
  "readySupplemental",
  "guildCreate",
  "guildDelete",
  "callCreate",
  "callDelete",
];

let exposedNames = [];
try {
  exposedNames = Object.getOwnPropertyNames(gateway);
} catch (error) {
  log("warn", "Could not inspect incoming gateway signals:", String(error));
}

const subscriptions = [];
for (const eventName of knownEvents) {
  let signal;
  try { signal = gateway[eventName]; } catch (_) { signal = null; }
  if (!signal) continue;

  try {
    phoenix.on(signal, (payload) => {
      if (!active) return;

      try {
        if (eventName === "guildCreate" || eventName === "readySupplemental") {
          cacheGuildMetadata(payload, null);
        }

        if (eventName === "readySupplemental") {
          // This event is the login snapshot; replace old server state before reading it.
          for (const [userId, state] of [...voiceStates]) {
            if (state.guildId) updateState(userId, null);
          }
          parseVoicePayload(payload, null);
        } else if (
          eventName === "voiceStateUpdate" ||
          eventName === "voiceStateUpdateBatch" ||
          eventName === "passiveUpdateV2" ||
          eventName === "guildCreate" ||
          eventName === "callCreate"
        ) {
          parseVoicePayload(payload, null);
        } else if (eventName === "guildDelete" && payload && payload.unavailable !== true) {
          const guildId = asId(payload.id ?? payload.guild_id);
          if (guildId) {
            for (const [userId, state] of [...voiceStates]) {
              if (state.guildId === guildId) updateState(userId, null);
            }
            guildNames.delete(guildId);
            for (const key of [...channelNames.keys()]) {
              if (key.startsWith(guildId + ":")) channelNames.delete(key);
            }
          }
        } else if (eventName === "callDelete" && payload && payload.unavailable !== true) {
          const channelId = asId(payload.channel_id ?? payload.channelId);
          if (channelId) {
            for (const [userId, state] of [...voiceStates]) {
              if (state.channelId === channelId) updateState(userId, null);
            }
          }
        }

        if (!receivedEvents.has(eventName)) {
          receivedEvents.add(eventName);
          log("info", "Gateway signal received:", eventName);
        }
      } catch (error) {
        logErrorOnce("gateway-" + eventName, "Failed to process", eventName, ":", String(error));
      }
    });
    subscriptions.push(eventName);
  } catch (error) {
    logErrorOnce("subscribe-" + eventName, "Could not subscribe to", eventName + ":", String(error));
  }
}

if (!subscriptions.includes("voiceStateUpdate")) {
  log("error", "The voiceStateUpdate gateway signal is unavailable. Check the Gateway permission and update Sunbird.");
} else {
  log("info", "Voice-state tracking connected.");
}
if (!subscriptions.includes("readySupplemental")) {
  log("warn", "readySupplemental is unavailable; initial voice states may appear only after members change voice channels.");
}
if (exposedNames.length) {
  const available = knownEvents.filter((name) => exposedNames.includes(name));
  log("info", "Available voice-related gateway signals:", available.length ? available.join(", ") : "none");
}

function registerSurface(name, register) {
  try {
    const remover = register();
    if (typeof remover !== "function") {
      log("warn", name + " registration returned no remover.");
      return null;
    }
    log("info", name + " registered.");
    return remover;
  } catch (error) {
    log("error", name + " registration failed:", String(error));
    return null;
  }
}

if (typeof phoenix.ui.addMenuAction === "function" && typeof phoenix.ui.showSheet === "function") {
  removeVoiceMenu = registerSurface("User voice information menu", () =>
    phoenix.ui.addMenuAction({
      target: "user",
      label: "Show voice information",
      priority: 0,
      // Do not hide the menu item based on the local voice-state cache.
      // A missing/stale gateway snapshot must not make the context action vanish.
      visible: () => true,
      onPress: openVoiceInfo,
    }));
} else {
  log("warn", "User voice information menu is unavailable on this Sunbird build.");
}

if (typeof phoenix.ui.addMemberDecoration === "function") {
  removeMember = registerSurface("Member-list indicator", () =>
    phoenix.ui.addMemberDecoration({ priority: 0, render: renderMember }));
} else {
  log("error", "This Sunbird build does not expose member decorations.");
}

if (typeof phoenix.ui.addMessageHeaderDecoration === "function") {
  removeHeader = registerSurface("Message-header indicator", () =>
    phoenix.ui.addMessageHeaderDecoration({ priority: 0, render: renderHeader }));
} else {
  log("warn", "This Sunbird build does not expose message-header decorations.");
}

if (typeof phoenix.ui.addProfileTab === "function") {
  removeProfileTab = registerSurface("Profile Voice status tab", () =>
    phoenix.ui.addProfileTab({
      title: "Voice status",
      priority: 0,
      render: profileBlocks,
    }));
} else if (typeof phoenix.ui.addProfileSection === "function") {
  log("warn", "Profile tabs are unavailable; falling back to a main-profile section.");
  removeProfileTab = registerSurface("Profile Voice status section", () =>
    phoenix.ui.addProfileSection({
      title: "Voice status",
      priority: 0,
      render: (ctx) => {
        const blocks = profileBlocks(ctx);
        return blocks.map((block) => (block.title ? block.title + ": " : "") + block.text).join("\n");
      },
    }));
} else {
  log("error", "This Sunbird build does not expose profile UI.");
}

phoenix.onUnload(() => {
  active = false;
  voiceStates.clear();
  guildNames.clear();
  channelNames.clear();
  userNames.clear();
  try { if (removeMember) removeMember(); } catch (error) { log("warn", "Member indicator cleanup failed:", String(error)); }
  try { if (removeHeader) removeHeader(); } catch (error) { log("warn", "Message-header cleanup failed:", String(error)); }
  try { if (removeProfileTab) removeProfileTab(); } catch (error) { log("warn", "Profile UI cleanup failed:", String(error)); }
  try { if (removeVoiceMenu) removeVoiceMenu(); } catch (error) { log("warn", "Voice information menu cleanup failed:", String(error)); }
  log("info", "Plugin unloaded.");
});

log("info", "UserVoiceShow 1.16.0 loaded (Desktop).");
