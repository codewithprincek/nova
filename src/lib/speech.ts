import type { VoicePreset } from "./types";

type RecognitionCtor = new () => SpeechRecognition;

type NovaTtsDebug = {
  voice: string | null;
  engine: "neural" | "browser";
  lang: string;
  pitch: number;
  rate: number;
  female: boolean;
};

let activeRec: SpeechRecognition | null = null;
let speakSeq = 0;
let activeAudio: HTMLAudioElement | null = null;
let ttsAbort: AbortController | null = null;

const NO_ENGINE =
  "Is browser me voice input nahi hai. Chrome ya Edge me kholo — Cursor ke andar mic kaam nahi karta.";

const DEVANAGARI = /[\u0900-\u097F]/;

const HINGLISH_WORDS = new Set([
  "hai",
  "hain",
  "hoon",
  "hun",
  "hu",
  "tha",
  "thi",
  "raha",
  "rahi",
  "rahe",
  "kya",
  "kyun",
  "kyu",
  "kaise",
  "kahan",
  "kaha",
  "kab",
  "kaun",
  "kitna",
  "kitni",
  "nahi",
  "nahin",
  "mat",
  "bilkul",
  "zaroor",
  "theek",
  "thik",
  "accha",
  "achha",
  "acha",
  "yaar",
  "bhai",
  "matlab",
  "namaste",
  "shukriya",
  "dhanyavaad",
  "ji",
  "aap",
  "aapka",
  "aapki",
  "aapke",
  "apna",
  "apne",
  "apni",
  "mera",
  "meri",
  "mere",
  "hum",
  "hamara",
  "hamari",
  "tum",
  "tumhara",
  "woh",
  "wo",
  "yeh",
  "ye",
  "karo",
  "karna",
  "karti",
  "karte",
  "bolo",
  "bolna",
  "sunao",
  "suno",
  "abhi",
  "phir",
  "toh",
  "bahut",
  "thoda",
  "thodi",
  "zyada",
  "chahiye",
  "sakti",
  "sakta",
  "main",
  "mai",
  "mein",
  "haan",
  "han",
  "gaya",
  "gayi",
  "kiya",
  "kiye",
  "pyari",
  "nova",
]);

function recognitionCtor(): RecognitionCtor | null {
  return window.SpeechRecognition ?? window.webkitSpeechRecognition ?? null;
}

export function canListen(): boolean {
  return recognitionCtor() !== null;
}

export function stopListening() {
  try {
    activeRec?.abort();
  } catch {
    // already stopped
  }
  activeRec = null;
}

function recognitionErrorMessage(code: string): string {
  switch (code) {
    case "not-allowed":
      return "Mic permission block hai. Address bar se Allow karo, Chrome/Edge me.";
    case "no-speech":
      return "Kuch suna nahi. Mic dabao aur saaf bol ke try karo.";
    case "audio-capture":
      return "Mic capture fail. Device check karo, phir Chrome me kholo.";
    case "network":
      return "Voice engine ko network chahiye. Online hokar Chrome me try karo.";
    case "service-not-allowed":
      return "Speech service block hai. Chrome/Edge me site allow karo.";
    case "aborted":
      return "Listening cancel ho gayi.";
    default:
      return code ? `Voice capture fail: ${code}.` : "Voice capture fail ho gaya.";
  }
}

async function requestMic(): Promise<void> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Mic API nahi mili. Chrome ya Edge me kholo, Prince.");
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    for (const track of stream.getTracks()) track.stop();
  } catch (err) {
    const name = err instanceof DOMException ? err.name : "";
    if (name === "NotAllowedError" || name === "PermissionDeniedError") {
      throw new Error("Mic permission nahi mili. Browser me mic Allow karo.");
    }
    if (name === "NotFoundError" || name === "DevicesNotFoundError") {
      throw new Error("Koi mic nahi mila. Headphones/mic lagao phir try karo.");
    }
    if (name === "NotReadableError" || name === "TrackStartError") {
      throw new Error("Mic busy hai. Doosri app band karke phir dabao.");
    }
    throw new Error("Mic open nahi hua. Chrome me allow karke dubara dabao.");
  }
}

export async function listenOnce(lang: string): Promise<string> {
  const Ctor = recognitionCtor();
  if (!Ctor) {
    throw new Error(NO_ENGINE);
  }

  await requestMic();

  return new Promise((resolve, reject) => {
    const rec = new Ctor();
    rec.lang = lang || "hi-IN";
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    activeRec = rec;

    let settled = false;
    let started = false;
    let heard = "";

    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(watchdog);
      if (activeRec === rec) activeRec = null;
      fn();
    };

    const watchdog = window.setTimeout(() => {
      if (settled) return;
      try {
        rec.stop();
      } catch {
        finish(() =>
          reject(new Error("Mic start nahi hua. Chrome/Edge me kholo aur permission allow karo.")),
        );
      }
    }, 12000);

    rec.onstart = () => {
      started = true;
    };

    rec.onresult = (event) => {
      let text = "";
      for (let i = 0; i < event.results.length; i += 1) {
        text += event.results[i]?.[0]?.transcript ?? "";
      }
      heard = text.trim();
      const last = event.results[event.results.length - 1];
      if (last?.isFinal && heard) {
        try {
          rec.stop();
        } catch {
          // onend will settle
        }
      }
    };

    rec.onerror = (event) => {
      const code = event.error || "";
      if (code === "aborted" && heard) return;
      if (code === "no-speech" && heard) return;
      finish(() => reject(new Error(recognitionErrorMessage(code))));
    };

    rec.onend = () => {
      finish(() => {
        if (heard) resolve(heard);
        else if (!started) {
          reject(new Error("Mic start nahi hua. Chrome/Edge me kholo — Cursor browser mic block kar sakta hai."));
        } else {
          reject(new Error("Kuch suna nahi. Mic dabao, bolo, phir ruko. Click-to-talk hai."));
        }
      });
    };

    try {
      rec.start();
    } catch {
      finish(() =>
        reject(new Error("Mic start nahi hua. Thodi der baad Chrome me phir try karo.")),
      );
    }
  });
}

function haltPlayback() {
  ttsAbort?.abort();
  ttsAbort = null;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // no synth
  }
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.removeAttribute("src");
      activeAudio.load();
    } catch {
      // already stopped
    }
    activeAudio = null;
  }
}

export function stopSpeaking() {
  speakSeq += 1;
  haltPlayback();
}

export function looksHinglish(text: string): boolean {
  if (DEVANAGARI.test(text)) return true;
  const words = text.toLowerCase().match(/[a-z']+/g) ?? [];
  if (!words.length) return false;
  let hits = 0;
  for (const word of words) {
    if (HINGLISH_WORDS.has(word)) hits += 1;
  }
  if (hits >= 2) return true;
  return hits >= 1 && words.length <= 10;
}

function isLabeledFemale(name: string): boolean {
  return /female|zira|heera|veena|swara|ananya|kavya|samantha|karen|moira|tessa|fiona|hazel|susan|victoria|aria|jenny|nira|sonia|neerja|raveena|aditi|priya|isha|हिन्दी/i.test(
    name,
  );
}

function isLabeledMale(name: string): boolean {
  if (isLabeledFemale(name)) return false;
  return /\b(male|david|mark|george|daniel|thomas|ravi|madhur|prabhat|hemant|kumar|rishi|sean|fred)\b/i.test(
    name,
  );
}

function waitForVoices(): Promise<SpeechSynthesisVoice[]> {
  if (!window.speechSynthesis) return Promise.resolve([]);
  const ready = window.speechSynthesis.getVoices();
  if (ready.length) return Promise.resolve(ready);
  return new Promise((resolve) => {
    const finish = () => {
      window.speechSynthesis.removeEventListener("voiceschanged", finish);
      window.clearTimeout(timer);
      resolve(window.speechSynthesis.getVoices());
    };
    const timer = window.setTimeout(finish, 1200);
    window.speechSynthesis.addEventListener("voiceschanged", finish);
  });
}

function pickFemaleVoice(
  voices: SpeechSynthesisVoice[],
  wantHindi: boolean,
  lang: string,
): { voice: SpeechSynthesisVoice | null; pitch: number; rate: number; female: boolean } {
  const want = lang.toLowerCase().replace("_", "-");
  const females = voices.filter((v) => isLabeledFemale(v.name) && !isLabeledMale(v.name));
  const unisex = voices.filter((v) => !isLabeledMale(v.name) && !isLabeledFemale(v.name));
  const pool = females.length ? females : unisex.length ? unisex : [];

  if (!pool.length) {
    return { voice: null, pitch: 1.18, rate: 0.95, female: false };
  }

  const score = (v: SpeechSynthesisVoice) => {
    let s = 0;
    const name = v.name;
    const vlang = v.lang.toLowerCase().replace("_", "-");
    const female = isLabeledFemale(name);
    if (isLabeledMale(name)) s -= 1000;
    if (female) s += 80;
    if (/swara|heera|ananya|kavya/i.test(name)) s += 55;
    if (/हिन्दी|veena|nira/i.test(name) || (/hindi/i.test(name) && female)) s += 42;
    if (wantHindi) {
      if (vlang === "hi-in" || vlang.startsWith("hi")) s += 50;
      if (vlang === "en-in") s += 16;
      if (/en-gb|en-us/.test(vlang)) s -= 28;
    } else {
      if (vlang === want) s += 36;
      if (vlang === "en-in" || /sonia|neerja|raveena|aditi/i.test(name)) s += 28;
      if (vlang.startsWith("en")) s += 8;
      if (vlang.startsWith("hi")) s += 10;
    }
    return s;
  };

  const best = [...pool].sort((a, b) => score(b) - score(a))[0];
  const female = isLabeledFemale(best.name) || /हिन्दी|heera|veena|swara/i.test(best.name);
  const hindiVoice = /hi-/.test(best.lang.toLowerCase().replace("_", "-")) || /हिन्दी|hindi|swara|heera/i.test(best.name);
  if (female && hindiVoice) return { voice: best, pitch: 1.08, rate: 0.96, female: true };
  if (female) return { voice: best, pitch: 1.12, rate: 0.96, female: true };
  return { voice: best, pitch: 1.18, rate: 0.95, female: false };
}

function stashTts(debug: NovaTtsDebug) {
  window.__NOVA_TTS = debug;
}

async function speakNeural(text: string, seq: number): Promise<boolean> {
  const ac = new AbortController();
  ttsAbort = ac;
  try {
    const res = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, voice: "hi-IN-SwaraNeural" }),
      signal: ac.signal,
    });
    if (seq !== speakSeq) return true;
    if (!res.ok) return false;
    const buf = await res.arrayBuffer();
    if (seq !== speakSeq) return true;
    if (buf.byteLength < 800) return false;
    const voice = res.headers.get("X-Nova-Voice") || "hi-IN-SwaraNeural";
    stashTts({
      voice,
      engine: "neural",
      lang: "hi-IN",
      pitch: 1.08,
      rate: 0.96,
      female: true,
    });
    console.debug("[NOVA TTS]", window.__NOVA_TTS);
    const blob = new Blob([buf], { type: res.headers.get("content-type") || "audio/mpeg" });
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    activeAudio = audio;
    await new Promise<void>((resolve, reject) => {
      audio.onended = () => resolve();
      audio.onerror = () => reject(new Error("audio play fail"));
      void audio.play().then(undefined, reject);
    });
    URL.revokeObjectURL(url);
    if (activeAudio === audio) activeAudio = null;
    return seq === speakSeq;
  } catch {
    return seq !== speakSeq;
  }
}

function speakBrowser(
  text: string,
  lang: string,
  wantHindi: boolean,
  voices: SpeechSynthesisVoice[],
  seq: number,
): Promise<void> {
  if (!window.speechSynthesis || seq !== speakSeq) return Promise.resolve();
  const utteranceLang = wantHindi ? "hi-IN" : lang;
  const picked = pickFemaleVoice(voices, wantHindi, utteranceLang);
  return new Promise((resolve) => {
    if (seq !== speakSeq) {
      resolve();
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = utteranceLang;
    utterance.rate = picked.rate;
    utterance.pitch = picked.pitch;
    stashTts({
      voice: picked.voice?.name ?? null,
      engine: "browser",
      lang: utteranceLang,
      pitch: picked.pitch,
      rate: picked.rate,
      female: picked.female,
    });
    console.debug("[NOVA TTS]", window.__NOVA_TTS);
    if (picked.voice) {
      try {
        utterance.voice = picked.voice;
      } catch {
        // ignore invalid voice objects
      }
    }
    utterance.onend = () => resolve();
    utterance.onerror = () => resolve();
    window.speechSynthesis.speak(utterance);
  });
}

export async function speak(
  text: string,
  lang: string,
  preset: VoicePreset = "hi-pyari",
): Promise<void> {
  speakSeq += 1;
  const seq = speakSeq;
  haltPlayback();
  const clean = text.replace(/[`*_#>-]/g, " ").replace(/\s+/g, " ").trim();
  if (!clean) return;

  const hinglish = looksHinglish(clean);
  const wantHindi = hinglish || lang.toLowerCase().startsWith("hi") || preset !== "en-in";
  const tryNeural = preset !== "hi-browser" && (preset === "hi-pyari" || wantHindi);

  if (tryNeural) {
    const handled = await speakNeural(clean, seq);
    if (handled || seq !== speakSeq) return;
  }

  const voices = await waitForVoices();
  if (seq !== speakSeq) return;
  await speakBrowser(clean, lang, wantHindi, voices, seq);
}
