export type ChatRole = "system" | "user" | "assistant";

export type ChatMessage = {
  role: Exclude<ChatRole, "system">;
  content: string;
};

export type ProviderId = "local" | "groq" | "openai" | "openrouter" | "ollama";

export type VoicePreset = "hi-pyari" | "hi-browser" | "en-in";

export const VOICE_PRESETS: Array<{
  id: VoicePreset;
  label: string;
  lang: "en-IN" | "hi-IN";
}> = [
  { id: "hi-pyari", label: "Hindi pyari — Swara neural", lang: "hi-IN" },
  { id: "hi-browser", label: "Hindi — browser female", lang: "hi-IN" },
  { id: "en-in", label: "English (India) female", lang: "en-IN" },
];

export function voiceLangForPreset(preset: VoicePreset): "en-IN" | "hi-IN" {
  return preset === "en-in" ? "en-IN" : "hi-IN";
}

export function isVoicePreset(value: unknown): value is VoicePreset {
  return value === "hi-pyari" || value === "hi-browser" || value === "en-in";
}

export type NovaConfig = {
  provider: ProviderId;
  baseUrl: string;
  model: string;
  apiKey: string;
  userName: string;
  voiceLang: "en-IN" | "hi-IN";
  voicePreset: VoicePreset;
  speakReplies: boolean;
};

export type ProviderPreset = {
  id: ProviderId;
  name: string;
  baseUrl: string;
  model: string;
  needsKey: boolean;
  hint: string;
};

export const LOCAL_CORE = {
  baseUrl: "http://127.0.0.1:8787/v1",
  model: "llama3.2",
} as const;

export const PROVIDERS: ProviderPreset[] = [
  {
    id: "local",
    name: "Local llama3.2",
    baseUrl: LOCAL_CORE.baseUrl,
    model: LOCAL_CORE.model,
    needsKey: false,
    hint: "Is machine ka llama3.2. Terminal me `npm run core` — key nahi chahiye.",
  },
  {
    id: "groq",
    name: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    model: "llama-3.3-70b-versatile",
    needsKey: true,
    hint: "console.groq.com — free, tez cloud.",
  },
  {
    id: "openai",
    name: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
    needsKey: true,
    hint: "platform.openai.com API key",
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "openai/gpt-4o-mini",
    needsKey: true,
    hint: "openrouter.ai — kai models ek key se",
  },
  {
    id: "ollama",
    name: "Ollama (local)",
    baseUrl: "http://127.0.0.1:11434/v1",
    model: "llama3.2",
    needsKey: false,
    hint: "Pehle `ollama serve` + `ollama pull llama3.2`",
  },
];

export const DEFAULT_CONFIG: NovaConfig = {
  provider: "local",
  baseUrl: LOCAL_CORE.baseUrl,
  model: LOCAL_CORE.model,
  apiKey: "",
  userName: "Prince",
  voiceLang: "hi-IN",
  voicePreset: "hi-pyari",
  speakReplies: true,
};

export function localCoreConfig(current: NovaConfig): NovaConfig {
  return {
    ...current,
    provider: "local",
    baseUrl: LOCAL_CORE.baseUrl,
    model: LOCAL_CORE.model,
    apiKey: "",
  };
}

export function isLinked(config: NovaConfig): boolean {
  const preset = PROVIDERS.find((p) => p.id === config.provider);
  if (!preset) return false;
  if (!config.baseUrl || !config.model) return false;
  return preset.needsKey ? config.apiKey.trim().length > 0 : true;
}
