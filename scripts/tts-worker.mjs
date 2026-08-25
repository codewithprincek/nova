import { webcrypto } from "node:crypto";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";

if (typeof globalThis.crypto === "undefined") {
  globalThis.crypto = webcrypto;
}

const SWARA = "hi-IN-SwaraNeural";
const NEURAL_VOICES = {
  swara: SWARA,
  "hi-IN-SwaraNeural": SWARA,
  ananya: "hi-IN-AnanyaNeural",
  "hi-IN-AnanyaNeural": "hi-IN-AnanyaNeural",
};

let ttsClient = null;
let ttsReady = null;
let ttsVoice = "";

function escapeSsml(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function chunkText(text, max = 1600) {
  const trimmed = text.trim();
  if (trimmed.length <= max) return [trimmed];
  const parts = [];
  let rest = trimmed;
  while (rest.length > max) {
    const window = rest.slice(0, max);
    const punct = Math.max(
      window.lastIndexOf("।"),
      window.lastIndexOf("."),
      window.lastIndexOf("!"),
      window.lastIndexOf("?"),
      window.lastIndexOf("\n"),
    );
    const space = window.lastIndexOf(" ");
    const cut = punct > max * 0.4 ? punct + 1 : space > 40 ? space : max;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

function bufferStream(stream, ms) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let settled = false;
    const timer = setTimeout(() => {
      stream.destroy();
      done(new Error("TTS timeout"));
    }, ms);
    const done = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (err) reject(err);
      else resolve(Buffer.concat(chunks));
    };
    stream.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    stream.once("error", (err) => done(err));
    stream.once("end", () => done());
  });
}

function resetTts() {
  try {
    ttsClient?.close();
  } catch {
    // ignore
  }
  ttsClient = null;
  ttsReady = null;
  ttsVoice = "";
}

function getTts(voiceName) {
  if (ttsReady && ttsVoice === voiceName) return ttsReady;
  resetTts();
  ttsVoice = voiceName;
  ttsReady = (async () => {
    const tts = new MsEdgeTTS();
    await tts.setMetadata(voiceName, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    ttsClient = tts;
    return tts;
  })();
  return ttsReady;
}

async function synthesizeNeural(text, voiceName) {
  const parts = chunkText(text);
  const buffers = [];
  for (const part of parts) {
    const tts = await getTts(voiceName);
    const { audioStream } = tts.toStream(escapeSsml(part), {
      rate: 0.96,
      pitch: "+8%",
    });
    const buf = await bufferStream(audioStream, 22000);
    if (buf.length < 400) {
      throw new Error("Empty neural audio");
    }
    buffers.push(buf);
  }
  return Buffer.concat(buffers);
}

process.on("message", async (msg) => {
  if (!msg || msg.type !== "speak") return;
  const voiceName = NEURAL_VOICES[msg.voice] || SWARA;
  try {
    const audio = await synthesizeNeural(String(msg.text || ""), voiceName);
    process.send?.({
      id: msg.id,
      ok: true,
      voice: voiceName,
      audio: audio.toString("base64"),
    });
  } catch (error) {
    resetTts();
    process.send?.({
      id: msg.id,
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
});
