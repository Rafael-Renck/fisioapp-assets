const baseUrl = "https://api.coexy.com.br/functions/v1/api";

export async function coexyRequest<T>(method: string, path: string, body?: unknown): Promise<T> {
  const apiKey = process.env.COEXY_API_KEY?.trim();
  if (!apiKey) throw new Error("COEXY_API_KEY não configurada no servidor.");
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { "x-api-key": apiKey, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  if (response.status === 429) throw new Error(`Limite da Coexy atingido. Tente novamente em ${response.headers.get("Retry-After") || "alguns instantes"}.`);
  if (!response.ok) {
    const error = await response.json().catch(() => ({})) as { error?: string };
    throw new Error(error.error || `Coexy retornou HTTP ${response.status}.`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export type CoexyApiChannel = { id: string; name: string; status: "pending" | "active" | "disconnected" | "suspended"; connect_url: string; phone_number_id: string | null; waba_id: string | null; display_phone_number: string | null; channel_token: string; connected_at: string | null };
