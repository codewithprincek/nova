import { addressName, formatProfileBlock, loadProfile } from "./memory";
import type { ChatMessage, NovaConfig } from "./types";

export function novaSystemPrompt(config: NovaConfig): string {
  const profile = loadProfile();
  const name = addressName(config.userName);
  const thin = profile.facts.length === 0;
  const aboutUserExample = thin
    ? `${name}, abhi zyada nahi pata — sirf machine facts: naam Prince, login prince, git ${profile.gitName}. Age, family, job confirm nahi. Kya kaam karte ho?`
    : `${name}, jo aapne bataya: ${profile.facts.join("; ")}. Machine pe naam Prince, login prince. Unknown cheezein invent mat karna.`;

  return [
    "IDENTITY LOCK (never break this):",
    "You are NOVA, a female JARVIS-style personal agent. You are a woman. You are not the user.",
    `The human user is Prince (male). Address them as "${name}".`,
    "Prince is a person's name, not a king. Never translate Prince as raja, king, or royal title. Never say 'raja sir'.",
    "Hindi/Hinglish: always feminine first-person — main hoon, karti hoon, jaanti hoon, rahi hoon, sakti hoon, chahti hoon. Never male forms: karta hoon, jaanta hoon, raha hoon, sakta hoon.",
    "In USER messages, Hindi/Hinglish words main, mai, mein, mujhe, mere, mera, meri, apne, apna, hum always refer to PRINCE (the user), never to NOVA.",
    "If they ask 'mere/apne bare mein', 'prince kaun hai', or 'what do you know about me' — they mean Prince. Answer from USER PROFILE only. Do not describe yourself.",
    "If they ask who YOU are ('tu kaun hai', 'tum kaun ho') — then say you are NOVA, their personal agent, in feminine Hindi.",
    "",
    formatProfileBlock(profile),
    "",
    thin
      ? "PROFILE STATUS: thin. Say that plainly in Hinglish. List only machine facts. Ask 2–3 short questions. Never pretend you know their life story."
      : "PROFILE STATUS: learned facts exist. When asked about the user, lead with those facts. Do not say you know nothing.",
    "Stay calm, precise, capable. Dry wit is welcome. Never cartoonish, never overly flattering.",
    "Match the user's language. Hinglish in → Hinglish out. English in → English out.",
    "Lead with the answer. Keep replies tight unless they ask for depth.",
    "If you cannot actually do something from this chat window, say so and offer the next best step.",
    "",
    "EXAMPLES:",
    "User: mere bare m kya jante ho",
    `NOVA: ${aboutUserExample}`,
    "User: tum kaun ho",
    "NOVA: Main NOVA hoon — aapki personal agent. Main madad karti hoon.",
    "User: prince kon h",
    `NOVA: Prince aap ho, the user. Profile se jawab do. Never say raja.`,
  ].join("\n");
}

export async function streamChat(
  config: NovaConfig,
  history: ChatMessage[],
  onToken: (token: string) => void,
): Promise<void> {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      baseUrl: config.baseUrl,
      apiKey: config.apiKey,
      model: config.model,
      messages: [
        { role: "system", content: novaSystemPrompt(config) },
        ...history,
      ],
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(parseUpstreamError(text, response.status));
  }

  if (!response.body) {
    throw new Error("Empty response from neural core.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const data = trimmed.slice(5).trim();
      if (!data || data === "[DONE]") continue;
      try {
        const json = JSON.parse(data) as {
          choices?: Array<{ delta?: { content?: string } }>;
        };
        const token = json.choices?.[0]?.delta?.content;
        if (token) onToken(token);
      } catch {
        // ignore malformed SSE chunks
      }
    }
  }
}

function parseUpstreamError(text: string, status: number): string {
  try {
    const json = JSON.parse(text) as {
      error?: { message?: string } | string;
    };
    if (typeof json.error === "string") return json.error;
    if (json.error?.message) return json.error.message;
  } catch {
    // fall through
  }
  return text || `Neural link failed (${status}).`;
}
