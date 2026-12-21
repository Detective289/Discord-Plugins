/*
 * Sunbird desktop port inspired by Equicord's UserVoiceShow.
 * Built by [Hyper_DetecTive](https://discord.com/users/1133097094673088585).
 * Original: https://github.com/Equicord/Equicord/tree/main/src/plugins/userVoiceShow
 * Original project copyright (c) 2023-2024 Vendicated and contributors.
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
// @name UserVoiceShow
// @description Show voice-channel indicators beside users, messages, and profiles.
// @version 1.0.0
// @author Hyper_DetecTive
// @platform desktop
// @permissions gateway

(() => {
  "use strict";
  const name = "UserVoiceShow";
  const voiceStates = new Map();
  const channels = new Map();
  const disposers = [];
  const settings = { showInMemberList: true, showInMessages: true, showInProfile: true, showMuteState: true };
  const safe = (fn) => { try { return fn(); } catch (_) { return undefined; } };

  function labelFor(state) {
    if (!state) return null;
    let icon = "🔊";
    if (settings.showMuteState) {
      if (state.deaf || state.selfDeaf) icon = "🔕";
      else if (state.mute || state.selfMute) icon = "🔇";
    }
    const channel = channels.get(state.channelId) || "a voice channel";
    return icon + " In " + channel;
  }
  function onVoiceState(payload) {
    const state = payload && (payload.voiceState || payload);
    const userId = state && (state.userId || state.user_id);
    if (!userId) return;
    const channelId = state.channelId ?? state.channel_id ?? null;
    if (!channelId) voiceStates.delete(String(userId));
    else voiceStates.set(String(userId), {
      channelId: String(channelId),
      mute: !!state.mute, deaf: !!state.deaf,
      selfMute: !!(state.selfMute ?? state.self_mute),
      selfDeaf: !!(state.selfDeaf ?? state.self_deaf)
    });
  }
  function listen(target, event, callback) {
    const signal = target && target[event];
    if (!signal || typeof signal.subscribe !== "function") return false;
    const sub = signal.subscribe(callback);
    if (typeof sub === "function") disposers.push(sub);
    else if (sub && typeof sub.unsubscribe === "function") disposers.push(() => sub.unsubscribe());
    return true;
  }
  function registerDecorations(phoenix) {
    const ui = phoenix.ui;
    if (typeof ui.addMemberDecoration === "function") {
      const dispose = safe(() => ui.addMemberDecoration(name, (ctx) => {
        if (!settings.showInMemberList) return null;
        const state = voiceStates.get(String(ctx?.user?.id ?? ctx?.userId ?? ""));
        const text = labelFor(state);
        return text ? { type: "text", text, tooltip: text } : null;
      }));
      if (typeof dispose === "function") disposers.push(dispose);
    }
    if (typeof ui.addMessageHeaderDecoration === "function") {
      const dispose = safe(() => ui.addMessageHeaderDecoration(name, (ctx) => {
        if (!settings.showInMessages) return null;
        const id = ctx?.message?.author?.id ?? ctx?.user?.id;
        const text = labelFor(voiceStates.get(String(id ?? "")));
        return text ? { type: "text", text, tooltip: text } : null;
      }));
      if (typeof dispose === "function") disposers.push(dispose);
    }
    if (typeof ui.addProfileSection === "function") {
      const dispose = safe(() => ui.addProfileSection(name, (ctx) => {
        if (!settings.showInProfile) return null;
        const id = ctx?.userId ?? ctx?.user?.id;
        const text = labelFor(voiceStates.get(String(id ?? "")));
        return text ? { type: "text", text } : null;
      }));
      if (typeof dispose === "function") disposers.push(dispose);
    }
  }
  function stop() {
    while (disposers.length) safe(disposers.pop());
    voiceStates.clear(); channels.clear();
  }
  const phoenix = globalThis.phoenix;
  if (!phoenix) { console.warn("[" + name + "] Phoenix API unavailable."); return; }
  safe(() => phoenix.settings.define(name, [
    { type: "switch", key: "showInMemberList", name: "Show in member list", value: true },
    { type: "switch", key: "showInMessages", name: "Show beside message authors", value: true },
    { type: "switch", key: "showInProfile", name: "Show in profiles", value: true },
    { type: "switch", key: "showMuteState", name: "Show mute and deafen state", value: true }
  ]));
  registerDecorations(phoenix);
  const hasVoiceEvent = listen(phoenix.gateway, "voiceStateUpdate", onVoiceState);
  listen(phoenix.gateway, "guildCreate", (guild) => {
    for (const channel of guild?.channels ?? []) if (channel?.id && channel?.name) channels.set(String(channel.id), channel.name);
  });
  if (!hasVoiceEvent) console.warn("[" + name + "] voiceStateUpdate gateway hook is unavailable in this Sunbird build.");
  if (typeof phoenix.onAccountSwitch === "function") {
    const dispose = phoenix.onAccountSwitch(() => { voiceStates.clear(); channels.clear(); });
    if (typeof dispose === "function") disposers.push(dispose);
  }
  if (typeof phoenix.onUnload === "function") phoenix.onUnload(stop);
  safe(() => phoenix.log.info(name + " loaded. Voice indicators appear as gateway voice-state events arrive."));
})();
