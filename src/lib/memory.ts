import seed from "../data/user-profile.seed.json";

const MEMORY_KEY = "nova.memory.v1";
const MAX_FACTS = 24;

export type UserProfile = {
  name: string;
  preferredAddress: string;
  osUsername: string;
  home: string;
  gitName: string;
  gitEmail: string;
  projects: string[];
  facts: string[];
};

type StoredMemory = {
  facts: string[];
};

const ROLE_NOISE = new Set([
  "theek",
  "thik",
  "theekhu",
  "ok",
  "okay",
  "fine",
  "good",
  "bad",
  "yahan",
  "wahan",
  "yahin",
  "here",
  "there",
  "busy",
  "ready",
  "free",
  "back",
  "home",
  "abhi",
  "acha",
  "accha",
  "haan",
  "han",
  "nahi",
  "nahin",
  "yes",
  "no",
  "sure",
]);

function looksSecret(text: string): boolean {
  return /api[_-]?key|password|passwd|secret|token|bearer\s|sk-[a-z0-9]|gsk_/i.test(text);
}

function loadStoredFacts(): string[] {
  try {
    const raw = localStorage.getItem(MEMORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StoredMemory;
    return Array.isArray(parsed.facts)
      ? parsed.facts.filter((f) => typeof f === "string" && f.trim() && !looksSecret(f))
      : [];
  } catch {
    return [];
  }
}

function saveStoredFacts(facts: string[]) {
  localStorage.setItem(MEMORY_KEY, JSON.stringify({ facts } satisfies StoredMemory));
}

export function loadProfile(): UserProfile {
  return {
    name: seed.name,
    preferredAddress: seed.preferredAddress,
    osUsername: seed.osUsername,
    home: seed.home,
    gitName: seed.gitName,
    gitEmail: seed.gitEmail,
    projects: [...seed.projects],
    facts: loadStoredFacts(),
  };
}

export function clearLearnedFacts(): UserProfile {
  saveStoredFacts([]);
  return loadProfile();
}

/** Settings may still say "prince sir"; prompt + HUD use Prince / sir. */
export function addressName(userName: string): string {
  const raw = userName.trim();
  if (!raw) return seed.preferredAddress;
  if (/^prince(\s+sir\.?)?$/i.test(raw)) return "Prince";
  return raw;
}

export function normalizeStoredUserName(userName: string): string {
  const raw = userName.trim();
  if (!raw) return seed.preferredAddress;
  if (/^prince\s+sir\.?$/i.test(raw)) return "Prince";
  return raw;
}

function isQuestion(text: string): boolean {
  return /[?]|(?:\b(?:kya|koun|kon|kaun|who|what|kaise|kahan|kab)\b)/i.test(text);
}

function cleanValue(value: string): string {
  return value
    .replace(/["'`]/g, "")
    .replace(/\s+/g, " ")
    .replace(/[.,!;:]+$/g, "")
    .trim();
}

function isRoleLike(value: string): boolean {
  const t = cleanValue(value);
  if (t.length < 2 || t.length > 48) return false;
  if (ROLE_NOISE.has(t.toLowerCase())) return false;
  if (/\d{6,}/.test(t)) return false;
  if (
    /\b(kar|karta|karti|rah|raha|rahi|puch|pooch|bol|baat|ja|aa|dekh|sun|samajh|asking|telling|trying|going|doing)\b/i.test(
      t,
    )
  ) {
    return false;
  }
  return /^[\p{L}\p{N}][\p{L}\p{N} +/&.-]*$/u.test(t);
}

export function extractFactsFromUserText(text: string): string[] {
  const t = text.replace(/\s+/g, " ").trim();
  if (!t || looksSecret(t)) return [];

  const facts: string[] = [];
  const nameMatch = t.match(
    /(?:mera naam|meri naam|my name is|i am called)\s+([A-Za-z\p{L}][\p{L} .'-]{0,40}?)(?:\s+(?:hai|hu|hun|hoon)\b|[.,!]|$)/iu,
  );
  if (nameMatch) {
    const name = cleanValue(nameMatch[1]);
    if (name && !/^(kya|kon|kaun|who)$/i.test(name)) {
      facts.push(`Name: ${name}`);
    }
  }

  const workMatch = t.match(
    /\b(?:main|mai|mein)\s+(.{2,40}?)\s+(?:karta|karti)\s+(?:hoon|hun|hu)\b/iu,
  );
  if (workMatch) {
    const work = cleanValue(workMatch[1]);
    if (work && work.length <= 40 && !/\b(nahi|nahin|not)\b/i.test(work)) {
      facts.push(`Work: ${work}`);
    }
  }

  const iWork = t.match(/\bi work(?:\s+as|\s+at)?\s+(.{2,40}?)(?:[.,!]|$)/i);
  if (iWork) {
    const work = cleanValue(iWork[1].replace(/^(a|an)\s+/i, ""));
    if (isRoleLike(work)) facts.push(`Work: ${work}`);
  }

  const iAm = t.match(/\bi(?:'m| am)\s+(?:a |an )?([a-z][\w +/&.-]{1,40}?)(?:[.,!]|$)/i);
  if (iAm && !isQuestion(t)) {
    const role = cleanValue(iAm[1]);
    if (isRoleLike(role)) facts.push(`Role: ${role}`);
  }

  const mainHoon = t.match(
    /\b(?:main|mai|mein)\s+([A-Za-z\p{L}][\p{L}\p{N} +/&.-]{1,40}?)\s+(?:hoon|hun|hu)\b/iu,
  );
  if (mainHoon && !workMatch) {
    const role = cleanValue(mainHoon[1]);
    if (isRoleLike(role)) facts.push(`Role: ${role}`);
  }

  const like = t.match(/\bmujhe\s+(.{2,40}?)\s+pasand\s+hai\b/iu);
  if (like) {
    const thing = cleanValue(like[1]);
    if (thing && !isQuestion(thing)) facts.push(`Likes: ${thing}`);
  }

  return facts.filter((f) => !looksSecret(f));
}

function mergeFacts(existing: string[], incoming: string[]): string[] {
  const out = [...existing];
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  const seen = new Set(out.map(norm));

  for (const fact of incoming) {
    const n = norm(fact);
    if (!n || seen.has(n)) continue;
    const prefix = fact.split(":")[0]?.trim().toLowerCase();
    if (prefix && fact.includes(":")) {
      const idx = out.findIndex((x) => x.split(":")[0]?.trim().toLowerCase() === prefix);
      if (idx >= 0) {
        out[idx] = fact;
        seen.add(n);
        continue;
      }
    }
    seen.add(n);
    out.push(fact);
  }

  return out.slice(-MAX_FACTS);
}

export function rememberFromUserText(text: string): UserProfile {
  const incoming = extractFactsFromUserText(text);
  if (incoming.length === 0) return loadProfile();
  saveStoredFacts(mergeFacts(loadStoredFacts(), incoming));
  return loadProfile();
}

export function isAskingAboutUser(text: string): boolean {
  const t = text
    .toLowerCase()
    .replace(/[?.!,]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const askingNova =
    (/\b(tum|tu|tujhe|tumhe|you)\b/.test(t) || /\bnova\b/.test(t)) &&
    /\b(kaun|kon|who)\b/.test(t) &&
    !/\b(mere|apne|prince)\b/.test(t);
  if (askingNova) return false;

  const aboutPrince =
    /\bprince\b/.test(t) &&
    /\b(kon|kaun|bare|baar|about|jante|jaante|janate|know|pata)\b/.test(t);
  const aboutSelf =
    /\b(mere|mera|meri|apne|apna|mujhe|mujhko)\b/.test(t) &&
    /\b(bare|baar|about|jante|jaante|janate|pata|know|puch|pooch)\b/.test(t);
  const english = /\b(who am i|about me|know about me|what do you know about me)\b/.test(t);
  return aboutPrince || aboutSelf || english;
}

export function answerAboutUser(profile: UserProfile, address: string): string {
  const machine = [
    `naam ${profile.name}`,
    `login ${profile.osUsername}`,
    `git ${profile.gitName}`,
    `local projects: ${profile.projects.join(", ")}`,
  ].join("; ");

  if (profile.facts.length === 0) {
    return `${address}, abhi zyada nahi pata — sirf is machine se: ${machine}. Age, family, job aapne confirm nahi kiya. Kya kaam karte ho? Kahan se ho? NOVA aapko Prince bole ya sir?`;
  }

  return `${address}, jo aapne bataya: ${profile.facts.join("; ")}. Machine se: ${machine}. Age/family tab tak nahi jab aap na bolo.`;
}

export function formatProfileBlock(profile: UserProfile): string {
  const learned =
    profile.facts.length > 0
      ? profile.facts.map((f) => `- ${f}`).join("\n")
      : "- (none yet — user has not told you extra facts)";

  return [
    "USER PROFILE — this is the HUMAN (Prince). It is not you.",
    `- Name: ${profile.name}`,
    `- OS username on this machine: ${profile.osUsername}`,
    `- Home directory: ${profile.home}`,
    `- Git identity: ${profile.gitName} <${profile.gitEmail}>`,
    `- Local projects in ~/development: ${profile.projects.join(", ")}`,
    "Learned from chat (only if listed):",
    learned,
    "Unknown unless listed above: age, family, hometown, job, hobbies. Do not invent any of that.",
  ].join("\n");
}
