import { useEffect, useMemo, useRef, useState } from "react";
import { HudCore } from "./components/HudCore";
import { SettingsModal } from "./components/SettingsModal";
import { streamChat } from "./lib/llm";
import {
  addressName,
  answerAboutUser,
  clearLearnedFacts,
  isAskingAboutUser,
  loadProfile,
  normalizeStoredUserName,
  rememberFromUserText,
  type UserProfile,
} from "./lib/memory";
import { canListen, listenOnce, speak, stopListening, stopSpeaking } from "./lib/speech";
import { loadConfig, saveConfig } from "./lib/storage";
import { probeCore } from "./lib/status";
import {
  isLinked,
  localCoreConfig,
  type ChatMessage,
  type NovaConfig,
} from "./lib/types";

const BOOT_LINES = [
  "Initializing neural core…",
  "Calibrating voice interface…",
  "Linking personal protocols…",
  "NOVA online.",
];

export default function App() {
  const [config, setConfig] = useState<NovaConfig>(() => loadConfig());
  const [profile, setProfile] = useState<UserProfile>(() => loadProfile());
  const [booted, setBooted] = useState(false);
  const [bootLine, setBootLine] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState("");
  const [clock, setClock] = useState(() => new Date());
  const scroller = useRef<HTMLDivElement>(null);
  const linked = isLinked(config);
  const who = addressName(config.userName);

  useEffect(() => {
    const tick = window.setInterval(() => setClock(new Date()), 1000);
    return () => window.clearInterval(tick);
  }, []);

  useEffect(() => {
    if (bootLine >= BOOT_LINES.length) {
      const done = window.setTimeout(() => setBooted(true), 700);
      return () => window.clearTimeout(done);
    }
    const t = window.setTimeout(() => setBootLine((n) => n + 1), bootLine === 3 ? 900 : 650);
    return () => window.clearTimeout(t);
  }, [bootLine]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [messages, thinking]);

  useEffect(() => {
    if (!booted || linked) return;
    let cancelled = false;
    void (async () => {
      const status = await probeCore();
      if (cancelled) return;
      const current = loadConfig();
      if (status.online && status.provider === "local") {
        persist(localCoreConfig(current));
        return;
      }
      if (status.online && status.provider === "ollama") {
        persist({
          ...current,
          provider: "ollama",
          baseUrl: "http://127.0.0.1:11434/v1",
          model: current.model || "llama3.2",
          apiKey: "",
        });
        return;
      }
      setSettingsOpen(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [booted, linked]);

  const time = useMemo(
    () =>
      clock.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }),
    [clock],
  );

  function persist(next: NovaConfig) {
    const cleaned = { ...next, userName: normalizeStoredUserName(next.userName) };
    setConfig(cleaned);
    saveConfig(cleaned);
    if (isLinked(cleaned)) setSettingsOpen(false);
  }

  async function send(text: string) {
    const prompt = text.trim();
    if (!prompt || thinking) return;
    setInput("");
    setError("");
    stopSpeaking();
    setSpeaking(false);

    let active = config;
    if (!isLinked(active)) {
      const status = await probeCore();
      if (status.online && status.provider === "local") {
        active = localCoreConfig(active);
        persist(active);
      } else if (status.online && status.provider === "ollama") {
        active = {
          ...active,
          provider: "ollama",
          baseUrl: "http://127.0.0.1:11434/v1",
          model: active.model || "llama3.2",
          apiKey: "",
        };
        persist(active);
      } else {
        setMessages((prev) => [
          ...prev,
          { role: "user", content: prompt },
          {
            role: "assistant",
            content: `${addressName(active.userName)}, model abhi linked nahi hai. Settings me "Local llama3.2" choose karo (npm run core chalna chahiye), ya Groq key paste karo.`,
          },
        ]);
        setSettingsOpen(true);
        return;
      }
    }

    const history: ChatMessage[] = [...messages, { role: "user", content: prompt }];
    const updated = rememberFromUserText(prompt);
    setProfile(updated);
    setMessages(history);
    setThinking(true);
    let reply = "";

    try {
      if (isAskingAboutUser(prompt)) {
        reply = answerAboutUser(updated, addressName(active.userName));
        setMessages([...history, { role: "assistant", content: reply }]);
      } else {
        await streamChat(active, history, (token) => {
          reply += token;
          setMessages([...history, { role: "assistant", content: reply }]);
        });
      }
      if (!reply.trim()) {
        throw new Error("Model ne khali jawab diya.");
      }
      if (active.speakReplies) {
        setSpeaking(true);
        await speak(reply, active.voiceLang, active.voicePreset);
        setSpeaking(false);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      setMessages([
        ...history,
        {
          role: "assistant",
          content: `${addressName(active.userName)}, link fail hua: ${message}`,
        },
      ]);
    } finally {
      setThinking(false);
    }
  }

  async function onMic() {
    if (thinking) return;
    if (listening) {
      stopListening();
      return;
    }
    stopSpeaking();
    setSpeaking(false);
    setListening(true);
    setError("");
    try {
      const heard = await listenOnce(config.voiceLang);
      setListening(false);
      if (heard) await send(heard);
    } catch (err) {
      setListening(false);
      const message = err instanceof Error ? err.message : String(err);
      if (!/cancel/i.test(message)) setError(message);
    }
  }

  return (
    <div className="app">
      <div className="scanlines" />
      <header className="topbar">
        <div className="brand">
          <span className="mark" />
          NOVA // PERSONAL AGENT
        </div>
        <div className={`status ${linked && booted ? "online" : "offline"}`}>
          {linked && booted ? "ONLINE" : "STANDBY"}
        </div>
        <div className="clock">{time}</div>
      </header>

      <main className="stage">
        <aside className="panel left">
          <h3>SYSTEMS</h3>
          <ul>
            <li>
              <span>Core</span>
              <b>{booted ? "READY" : "BOOT"}</b>
            </li>
            <li>
              <span>Voice</span>
              <b>{listening ? "LISTEN" : canListen() ? "ARMED" : "CHROME"}</b>
            </li>
            <li>
              <span>Link</span>
              <b>{linked ? config.provider.toUpperCase() : "NONE"}</b>
            </li>
            <li>
              <span>Model</span>
              <b className="truncate">{config.model || "—"}</b>
            </li>
            <li>
              <span>User</span>
              <b className="truncate">{who}</b>
            </li>
            <li>
              <span>Memory</span>
              <b>{profile.facts.length ? `${profile.facts.length} LEARNED` : "SEED"}</b>
            </li>
          </ul>
          <button type="button" className="btn ghost full" onClick={() => setSettingsOpen(true)}>
            Settings
          </button>
        </aside>

        <section className="center">
          <HudCore
            booted={booted}
            listening={listening}
            speaking={speaking}
            thinking={thinking}
          />
        </section>

        <aside className="panel right">
          <h3>TRANSCRIPT</h3>
          <div className="transcript" ref={scroller}>
            {messages.length === 0 && (
              <p className="empty">
                {who}, command waiting. Type karo ya mic dabao.
              </p>
            )}
            {messages.map((m, i) => (
              <article key={`${m.role}-${i}`} className={m.role}>
                <div className="who">{m.role === "user" ? who : "NOVA"}</div>
                <p>{m.content}</p>
              </article>
            ))}
            {thinking && <div className="pulse">processing…</div>}
          </div>
        </aside>
      </main>

      <footer className="composer">
        {error && <div className="err">{error}</div>}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
        >
          <button
            type="button"
            className={`mic ${listening ? "hot" : ""}`}
            onClick={() => void onMic()}
            disabled={thinking}
            aria-pressed={listening}
            aria-label={listening ? "Stop listening" : "Start voice input"}
            title={
              listening
                ? "Listening — click to stop"
                : canListen()
                  ? "Click to talk"
                  : "Chrome ya Edge me kholo — is browser me voice input nahi hai"
            }
          >
            {listening ? "●" : "◉"}
          </button>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="NOVA se baat karo…"
            disabled={!booted}
          />
          <button type="submit" className="btn" disabled={!booted || !input.trim()}>
            Send
          </button>
        </form>
      </footer>

      {!booted && (
        <div className="boot">
          <div className="boot-inner">
            <div className="boot-title">NOVA</div>
            <ul>
              {BOOT_LINES.slice(0, bootLine + 1).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <SettingsModal
        open={settingsOpen}
        firstRun={!linked}
        config={config}
        profile={profile}
        onForget={() => setProfile(clearLearnedFacts())}
        onClose={() => setSettingsOpen(false)}
        onSave={persist}
      />
    </div>
  );
}
