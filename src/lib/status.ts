export type CoreStatus = {
  online: boolean;
  provider: "local" | "ollama" | null;
};

export async function probeCore(): Promise<CoreStatus> {
  try {
    const response = await fetch("/api/status");
    if (!response.ok) return { online: false, provider: null };
    return (await response.json()) as CoreStatus;
  } catch {
    return { online: false, provider: null };
  }
}
