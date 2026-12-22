/*
 * UserVoiceShow — Sunbird / Discord Phoenix plugin.
 * Built by Hyper_DetecTive.
 * Derived from Sunbird's voice-indicator plugin:
 * https://github.com/sunbird-tools/sunbird/tree/main/plugins/voice-indicator
 * Licensed under EUPL-1.2; see LICENSE-EUPL-1.2.txt.
 */
// @name UserVoiceShow
// @description Shows voice-channel status beside members, message authors, and profiles.
// @version 1.2.0
// @author Hyper_DetecTive
// @platform desktop
// @permissions gateway

(() => {
  "use strict";

  const PLUGIN = "UserVoiceShow";
  const phoenixApi = globalThis.phoenix;
  if (!phoenixApi || !phoenixApi.gateway || !phoenixApi.ui) return;

  const voice = new Map();
  const channelNames = new Map();
  let memberDecoration;
  let headerDecoration;
  let profileSection;
  let active = true;

  const options = phoenixApi.settings.define({
    showInMemberList: {
      type: "switch",
      default: true,
      onChange: () => refreshAll()
    },
    showInMessages: {
      type: "switch",
      default: true,
      onChange: () => refreshAll()
    },
    showInProfiles: {
      type: "switch",
      default: true,
      onChange: () => refreshAll()
    },
    showMuteState: {
      type: "switch",
      default: true,
      onChange: () => refreshAll()
    },
    showChannelName: {
      type: "switch",
      default: true,
      onChange: () => refreshAll()
    }
  });

  function log(level, message) {
    try {
      const logger = phoenixApi.log;
      if (logger && typeof logger[level] === "function") {
        logger[level]("[" + PLUGIN + "] " + message);
      }
    } catch (_) {}
  }

  function toId(value) {
    if (value === undefined || value === null || value === "") return null;
    return String(value);
  }

  function invalidate(userId) {
    const id = toId(userId);
    if (!id) return;
    try { if (memberDecoration && memberDecoration.update) memberDecoration.update(id); } catch (_) {}
    try { if (headerDecoration && headerDecoration.update) headerDecoration.update(id); } catch (_) {}
    try { if (profileSection && profileSection.update) profileSection.update(id); } catch (_) {}
  }

  function refreshAll() {
    if (!active) return;
    for (const userId of voice.keys()) invalidate(userId);
  }

  function sameState(a, b) {
    return !!a && !!b &&
      a.channelId === b.channelId &&
      a.guildId === b.guildId &&
      a.muted === b.muted &&
      a.deafened === b.deafened;
  }

  function track(userId, next) {
    const id = toId(userId);
    if (!id) return;
    const previous = voice.get(id);
    if (!next || !next.channelId) {
      if (voice.delete(id)) invalidate(id);
      return;
    }
    if (!sameState(previous, next)) {
      voice.set(id, next);
      invalidate(id);
    }
  }

  function stateFrom(payload, inheritedGuild) {
    const channelId = toId(payload.channel_id ?? payload.channelId);
    if (!channelId) return null;
    const flag = (key, alternate) => !!(payload[key] ?? (alternate ? payload[alternate] : false));
    return {
      channelId,
      guildId: toId(payload.guild_id ?? payload.guildId ?? inheritedGuild),
      muted: flag("self_mute", "selfMute") || flag("mute"),
      deafened: flag("self_deaf", "selfDeaf") || flag("deaf")
    };
  }

  function readVoiceData(value, inheritedGuild) {
    if (!value || !active) return;
    if (Array.isArray(value)) {
      for (const item of value) readVoiceData(item, inheritedGuild);
      return;
    }
    if (typeof value !== "object") return;

    const guildId = toId(value.guild_id ?? value.guildId ?? value.id) || inheritedGuild;
    const userId = toId(value.user_id ?? value.userId);
    if (userId) track(userId, stateFrom(value, guildId));

    if (value.voice_states) readVoiceData(value.voice_states, guildId);
    if (value.voiceStates) readVoiceData(value.voiceStates, guildId);
    if (value.guilds) readVoiceData(value.guilds, null);
    if (value.updated_voice_states) readVoiceData(value.updated_voice_states, guildId);
    if (value.voice_states_update) readVoiceData(value.voice_states_update, guildId);

    if (Array.isArray(value.removed_voice_states)) {
      for (const removed of value.removed_voice_states) {
        const removedId = toId(
          typeof removed === "object" && removed !== null
            ? (removed.user_id ?? removed.userId ?? removed.id)
            : removed
        );
        if (removedId) {
          const current = voice.get(removedId);
          if (!guildId || (current && current.guildId === guildId)) track(removedId, null);
        }
      }
    }
  }

  function clearGuild(guildId) {
    const id = toId(guildId);
    if (!id) return;
    for (const [userId, state] of voice) {
      if (state.guildId === id) track(userId, null);
    }
    for (const channelId of channelNames.keys()) {
      // Channel names are also refreshed by later GUILD_CREATE events.
      if (channelId === id) channelNames.delete(channelId);
    }
  }

  function readGuildChannels(guild) {
    if (!guild || typeof guild !== "object") return;
    const channels = guild.channels;
    if (!Array.isArray(channels)) return;
    for (const channel of channels) {
      if (channel && channel.id !== undefined && channel.name) {
        channelNames.set(String(channel.id), String(channel.name));
      }
    }
  }

  function displayFor(userId) {
    const state = voice.get(toId(userId));
    if (!state) return null;

    let icon = "🔊";
    let status = "In voice";
    if (options.showMuteState) {
      if (state.deafened) {
        icon = "🔕";
        status = "Deafened";
      } else if (state.muted) {
        icon = "🔇";
        status = "Muted";
      }
    }

    const channelName = channelNames.get(state.channelId);
    const channelText = options.showChannelName
      ? " · " + (channelName ? "#" + channelName : "voice channel")
      : "";
    return { text: icon + " " + status + channelText, color: state.muted || state.deafened ? 0xFFF23F43 : 0xFF23A55A };
  }

  function renderMember(ctx) {
    if (!options.showInMemberList) return null;
    return displayFor(ctx && ctx.userId);
  }

  function renderHeader(ctx) {
    if (!options.showInMessages) return null;
    return displayFor(ctx && ctx.userId);
  }

  function renderProfile(ctx) {
    if (!options.showInProfiles) return null;
    const result = displayFor(ctx && ctx.userId);
    return result ? { text: result.text, color: result.color } : null;
  }

  function onGatewayEvent(eventName, callback, required) {
    try {
      const signal = phoenixApi.gateway[eventName];
      if (!signal) {
        if (required) log("warn", "Gateway event " + eventName + " is not available in this Phoenix build.");
        return false;
      }
      phoenixApi.on(signal, callback);
      return true;
    } catch (error) {
      log("warn", "Could not register " + eventName + ": " + String(error));
      return false;
    }
  }

  function handleVoiceState(payload) {
    readVoiceData(payload, null);
  }

  function handleSupplemental(payload) {
    // Supplemental READY data is the initial snapshot after login/reconnect.
    for (const [userId, state] of voice) {
      if (state.guildId) track(userId, null);
    }
    readVoiceData(payload, null);
  }

  function handlePassiveUpdate(payload) {
    if (!payload || typeof payload !== "object") return;
    const guildId = toId(payload.guild_id ?? payload.guildId);
    if (!guildId) return;
    if (Array.isArray(payload.updated_voice_states)) {
      readVoiceData(payload.updated_voice_states, guildId);
    }
    if (Array.isArray(payload.removed_voice_states)) {
      for (const removed of payload.removed_voice_states) {
        const id = toId(typeof removed === "object" && removed !== null
          ? (removed.user_id ?? removed.userId ?? removed.id)
          : removed);
        const current = id ? voice.get(id) : null;
        if (id && current && current.guildId === guildId) track(id, null);
      }
    }
  }

  function handleGuildCreate(guild) {
    readGuildChannels(guild);
    readVoiceData(guild, toId(guild && guild.id));
  }

  function handleGuildDelete(guild) {
    if (guild && guild.unavailable === true) return;
    clearGuild(guild && guild.id);
  }

  function handleCallDelete(payload) {
    if (!payload) return;
    const channelId = toId(payload.channel_id ?? payload.channelId);
    if (!channelId) return;
    for (const [userId, state] of voice) {
      if (state.channelId === channelId) track(userId, null);
    }
  }

  try {
    if (typeof phoenixApi.ui.addMemberDecoration === "function") {
      memberDecoration = phoenixApi.ui.addMemberDecoration({
        priority: 0,
        render: renderMember
      });
    }
    if (typeof phoenixApi.ui.addMessageHeaderDecoration === "function") {
      headerDecoration = phoenixApi.ui.addMessageHeaderDecoration({
        priority: 0,
        render: renderHeader
      });
    }
    if (typeof phoenixApi.ui.addProfileSection === "function") {
      profileSection = phoenixApi.ui.addProfileSection({
        title: "Voice status",
        priority: 0,
        render: renderProfile
      });
    }
  } catch (error) {
    log("error", "UI registration failed: " + String(error));
  }

  const requiredVoiceHook = onGatewayEvent("voiceStateUpdate", handleVoiceState, true);
  onGatewayEvent("readySupplemental", handleSupplemental, false);
  onGatewayEvent("guildCreate", handleGuildCreate, false);
  onGatewayEvent("guildDelete", handleGuildDelete, false);
  onGatewayEvent("voiceStateUpdateBatch", handleVoiceState, false);
  onGatewayEvent("passiveUpdateV2", handlePassiveUpdate, false);
  onGatewayEvent("callCreate", handleVoiceState, false);
  onGatewayEvent("callDelete", handleCallDelete, false);

  phoenixApi.onUnload(() => {
    active = false;
    voice.clear();
    channelNames.clear();
    try { if (memberDecoration) memberDecoration(); } catch (_) {}
    try { if (headerDecoration) headerDecoration(); } catch (_) {}
    try { if (profileSection) profileSection(); } catch (_) {}
  });

  log("info", requiredVoiceHook
    ? "Loaded. Waiting for Discord voice-state events."
    : "Loaded, but this Phoenix build did not expose voiceStateUpdate; indicators cannot update.");
})();
