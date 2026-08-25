import { useEffect, useState } from "react";
import type { UserProfile } from "../lib/memory";
import { PROVIDERS, VOICE_PRESETS, voiceLangForPreset, type NovaConfig, type ProviderId, type VoicePreset } from "../lib/types";
import { speak, stopSpeaking } from "../lib/speech";

type SettingsModalProps = {
  open: boolean;
  firstRun: boolean;
  config: NovaConfig;
  profile: UserProfile;
  onClose: () => void;
  onSave: (config: NovaConfig) => void;
  onForget: () => void;
};

export function SettingsModal({
  open,
  firstRun,
  config,
  profile,
  onClose,
  onSave,
  onForget,
}: SettingsModalProps) {
  const [draft, setDraft] = useState(config);
  const [voiceTest, setVoiceTest] = useState("");
  const [testingVoice, setTestingVoice] = useState(false);

  useEffect(() => {
    if (open) {
      setDraft(config);
      setVoiceTest("");
    }
  }, [open, config]);

  if (!open) return null;

  function applyProvider(id: ProviderId) {
    const preset = PROVIDERS.find((p) => p.id === id);
    if (!preset) return;
    setDraft((prev) => ({
      ...prev,
      provider: id,
      baseUrl: preset.baseUrl,
      model: preset.model,
    }));
  }

  function applyVoice(preset: VoicePreset) {
    setDraft((prev) => ({
      ...prev,
      voicePreset: preset,
      voiceLang: voiceLangForPreset(preset),
    }));
    setVoiceTest("");
  }

  async function testVoice() {
    if (testingVoice) {
      stopSpeaking();
      setTestingVoice(false);
      return;
    }
    setTestingVoice(true);
    setVoiceTest("");
    try {
      await speak("Namaste Prince. Main NOVA hoon.", draft.voiceLang, draft.voicePreset);
      const debug = window.__NOVA_TTS;
      setVoiceTest(
        debug?.voice
          ? `${debug.engine === "neural" ? "Neural" : "Browser"}: ${debug.voice}`
          : "Voice test complete.",
      );
    } catch {
      setVoiceTest("Voice test fail — browser fallback try karo.");
    } finally {
      setTestingVoice(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={firstRun ? undefined : onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-kicker">{firstRun ? "NEURAL LINK REQUIRED" : "NOVA CONFIG"}</div>
        <h2>{firstRun ? "Core ko model se jodo" : "Settings"}</h2>
        <p className="modal-copy">
          NOVA local HUD hai. Sabse simple: Local llama3.2 — is machine pe model already hai, key nahi chahiye. Cloud ke liye Groq/OpenAI key.
        </p>

        <label>
          Provider
          <select
            value={draft.provider}
            onChange={(e) => applyProvider(e.target.value as ProviderId)}
          >
            {PROVIDERS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <p className="hint">{PROVIDERS.find((p) => p.id === draft.provider)?.hint}</p>

        <label>
          Base URL
          <input
            value={draft.baseUrl}
            onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
          />
        </label>
        <label>
          Model
          <input
            value={draft.model}
            onChange={(e) => setDraft({ ...draft, model: e.target.value })}
          />
        </label>
        {PROVIDERS.find((p) => p.id === draft.provider)?.needsKey !== false && (
          <label>
            API key
            <input
              type="password"
              autoComplete="off"
              value={draft.apiKey}
              onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
              placeholder="sk-... / gsk_..."
            />
          </label>
        )}
        <label>
          Aapka naam (NOVA aapko aise bolegi)
          <input
            value={draft.userName}
            onChange={(e) => setDraft({ ...draft, userName: e.target.value })}
            placeholder="Prince"
          />
        </label>

        <div className="memory-box">
          <div className="memory-head">User memory</div>
          <p className="hint">
            Seed: {profile.name} · {profile.gitName} · {profile.projects.length} local projects.
            {profile.facts.length
              ? ` Chat se ${profile.facts.length} fact(s).`
              : " Chat se abhi extra fact nahi."}
          </p>
          {profile.facts.length > 0 && (
            <ul className="memory-facts">
              {profile.facts.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
            </ul>
          )}
          {profile.facts.length > 0 && (
            <button type="button" className="btn ghost full" onClick={onForget}>
              Forget learned facts
            </button>
          )}
        </div>
        <label>
          Voice
          <select
            value={draft.voicePreset}
            onChange={(e) => applyVoice(e.target.value as VoicePreset)}
          >
            {VOICE_PRESETS.map((voice) => (
              <option key={voice.id} value={voice.id}>
                {voice.label}
              </option>
            ))}
          </select>
        </label>
        <p className="hint">Default: Hindi pyari / Swara. Hinglish pe bhi yahi female voice — male nahi.</p>
        <button type="button" className="btn ghost full voice-test" onClick={() => void testVoice()}>
          {testingVoice ? "Stop test" : "Test: Namaste Prince"}
        </button>
        {voiceTest && <p className="hint voice-test-result">{voiceTest}</p>}
        <label className="check">
          <input
            type="checkbox"
            checked={draft.speakReplies}
            onChange={(e) => setDraft({ ...draft, speakReplies: e.target.checked })}
          />
          Replies bol ke sunaao
        </label>

        <div className="modal-actions">
          {firstRun ? (
            <button type="button" className="btn ghost" onClick={onClose}>
              Pehle HUD dekho
            </button>
          ) : (
            <button type="button" className="btn ghost" onClick={onClose}>
              Cancel
            </button>
          )}
          <button type="button" className="btn" onClick={() => onSave(draft)}>
            Link & go online
          </button>
        </div>
      </div>
    </div>
  );
}
