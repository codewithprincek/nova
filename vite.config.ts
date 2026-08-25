import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import type { IncomingMessage, ServerResponse } from "node:http";
import { fork, type ChildProcess } from "node:child_process";
import path from "node:path";

const SWARA = "hi-IN-SwaraNeural";
const NEURAL_VOICES: Record<string, string> = {
  swara: SWARA,
  "hi-IN-SwaraNeural": SWARA,
  ananya: "hi-IN-AnanyaNeural",
  "hi-IN-AnanyaNeural": "hi-IN-AnanyaNeural",
};

type TtsResponse =
  | { id: number; ok: true; voice: string; audio: string }
  | { id: number; ok: false; error: string };

let ttsWorker: ChildProcess | null = null;
let ttsReqId = 0;
const ttsPending = new Map<
  number,
  { resolve: (value: { audio: Buffer; voice: string }) => void; reject: (err: Error) => void }
>();

function stopTtsWorker() {
  for (const [, pending] of ttsPending) {
    pending.reject(new Error("TTS worker stopped"));
  }
  ttsPending.clear();
  if (ttsWorker && !ttsWorker.killed) {
    ttsWorker.kill();
  }
  ttsWorker = null;
}

function getTtsWorker(): ChildProcess {
  if (ttsWorker && !ttsWorker.killed) return ttsWorker;
  const child = fork(path.resolve(process.cwd(), "scripts/tts-worker.mjs"), [], {
    cwd: process.cwd(),
    stdio: ["ignore", "inherit", "inherit", "ipc"],
  });
  child.on("message", (raw: TtsResponse) => {
    const pending = ttsPending.get(raw.id);
    if (!pending) return;
    ttsPending.delete(raw.id);
    if (raw.ok) pending.resolve({ audio: Buffer.from(raw.audio, "base64"), voice: raw.voice });
    else pending.reject(new Error(raw.error || "TTS failed"));
  });
  child.on("exit", () => {
    if (ttsWorker === child) ttsWorker = null;
    for (const [, pending] of ttsPending) {
      pending.reject(new Error("TTS worker exited"));
    }
    ttsPending.clear();
  });
  ttsWorker = child;
  return child;
}

function synthesizeNeural(text: string, voiceName: string): Promise<{ audio: Buffer; voice: string }> {
  return new Promise((resolve, reject) => {
    const id = ++ttsReqId;
    const timer = setTimeout(() => {
      ttsPending.delete(id);
      reject(new Error("TTS timeout"));
    }, 25000);
    ttsPending.set(id, {
      resolve: (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      reject: (err) => {
        clearTimeout(timer);
        reject(err);
      },
    });
    getTtsWorker().send({ type: "speak", id, text, voice: voiceName });
  });
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

async function handleChat(req: IncomingMessage, res: ServerResponse) {
  try {
    const payload = JSON.parse(await readBody(req)) as {
      baseUrl: string;
      apiKey?: string;
      model: string;
      messages: unknown[];
    };

    const base = String(payload.baseUrl || "").replace(/\/$/, "");
    if (!base) {
      res.statusCode = 400;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: "Missing baseUrl" }));
      return;
    }

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (payload.apiKey) {
      headers.Authorization = `Bearer ${payload.apiKey}`;
    }

    const upstream = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: payload.model,
        messages: payload.messages,
        stream: true,
        temperature: 0.7,
      }),
    });

    res.statusCode = upstream.status;
    res.setHeader(
      "Content-Type",
      upstream.headers.get("content-type") || "text/event-stream",
    );
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    if (!upstream.body) {
      res.end();
      return;
    }

    const reader = upstream.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(Buffer.from(value));
    }
    res.end();
  } catch (error) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }));
  }
}

async function handleTts(req: IncomingMessage, res: ServerResponse) {
  try {
    const payload = JSON.parse(await readBody(req)) as { text?: string; voice?: string };
    const raw = String(payload.text || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 4000);
    if (!raw) {
      res.statusCode = 400;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: "Missing text" }));
      return;
    }
    const voiceName = NEURAL_VOICES[String(payload.voice || "swara")] || SWARA;
    const { audio, voice } = await synthesizeNeural(raw, voiceName);
    res.statusCode = 200;
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Nova-Voice", voice);
    res.end(audio);
  } catch (error) {
    res.statusCode = 502;
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        error: error instanceof Error ? error.message : String(error),
        fallback: "browser",
      }),
    );
  }
}

async function handleStatus(res: ServerResponse) {
  res.setHeader("Content-Type", "application/json");
  const targets: Array<{ provider: "local" | "ollama"; url: string }> = [
    { provider: "local", url: "http://127.0.0.1:8787/health" },
    { provider: "ollama", url: "http://127.0.0.1:11434/api/tags" },
  ];
  for (const target of targets) {
    try {
      const upstream = await fetch(target.url, { signal: AbortSignal.timeout(1500) });
      if (upstream.ok) {
        res.end(JSON.stringify({ online: true, provider: target.provider }));
        return;
      }
    } catch {
      // try next
    }
  }
  res.end(JSON.stringify({ online: false, provider: null }));
}

function novaProxy(): Plugin {
  const middleware = (
    req: IncomingMessage,
    res: ServerResponse,
    next: () => void,
  ) => {
    const url = req.url?.split("?")[0];
    if (url === "/api/status" && (req.method === "GET" || req.method === "HEAD")) {
      void handleStatus(res);
      return;
    }
    if (url === "/api/tts" && req.method === "GET") {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ engine: "neural", voice: SWARA, name: "Hindi pyari / Swara" }));
      return;
    }
    if (url === "/api/tts" && req.method === "POST") {
      void handleTts(req, res);
      return;
    }
    if (url !== "/api/chat" || req.method !== "POST") {
      next();
      return;
    }
    void handleChat(req, res);
  };

  return {
    name: "nova-proxy",
    configureServer(server) {
      server.middlewares.use(middleware);
      const stop = () => stopTtsWorker();
      server.httpServer?.once("close", stop);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
      server.httpServer?.once("close", () => stopTtsWorker());
    },
  };
}

export default defineConfig({
  plugins: [react(), novaProxy()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
  },
});
