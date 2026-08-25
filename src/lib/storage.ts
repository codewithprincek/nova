import { normalizeStoredUserName } from "./memory";
import {
  DEFAULT_CONFIG,
  isVoicePreset,
  voiceLangForPreset,
  type NovaConfig,
} from "./types";

const KEY = "nova.config.v1";

export function loadConfig(): NovaConfig {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_CONFIG };
    const parsed = JSON.parse(raw) as Partial<NovaConfig>;
    const merged: NovaConfig = { ...DEFAULT_CONFIG, ...parsed };
    merged.userName = normalizeStoredUserName(merged.userName || DEFAULT_CONFIG.userName);
    if (!isVoicePreset(parsed.voicePreset)) {
      merged.voicePreset = DEFAULT_CONFIG.voicePreset;
      merged.voiceLang = voiceLangForPreset(merged.voicePreset);
    } else {
      merged.voiceLang = voiceLangForPreset(merged.voicePreset);
    }
    if (
      merged.userName !== parsed.userName ||
      merged.voicePreset !== parsed.voicePreset ||
      merged.voiceLang !== parsed.voiceLang
    ) {
      localStorage.setItem(KEY, JSON.stringify(merged));
    }
    return merged;
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function saveConfig(config: NovaConfig) {
  const next = { ...config, userName: normalizeStoredUserName(config.userName) };
  localStorage.setItem(KEY, JSON.stringify(next));
}
