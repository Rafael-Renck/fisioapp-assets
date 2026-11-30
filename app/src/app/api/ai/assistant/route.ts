import { getSession, noStore, physioSpace, recordUsage } from "../../../../lib/platform";
import { interpretAssistantMessage, type AssistantDraft } from "../../../../lib/assistant-operations";

export const runtime = "nodejs";
const requests = new Map<string, number[]>();

export async function POST(request: Request) {
  const session = await getSession(request), spaceId = await physioSpace(request);
  if (!session || !spaceId) return noStore(Response.json({ error: "Acesso não autorizado." }, { status: 401 }));
  const now = Date.now(), recent = (requests.get(session.user.id) || []).filter(time => now - time < 60_000);
  if (recent.length >= 20) return noStore(Response.json({ error: "Muitas mensagens em pouco tempo. Aguarde um minuto." }, { status: 429 }));
  recent.push(now); requests.set(session.user.id, recent);
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return noStore(Response.json({ error: "A Luma ainda não foi configurada." }, { status: 503 }));
  try {
    const body = await request.json() as { message?: unknown; draft?: AssistantDraft };
    const message = typeof body.message === "string" ? body.message.trim().slice(0, 2000) : "";
    if (!message) throw new Error("Escreva o que deseja fazer.");
    const result = await interpretAssistantMessage(spaceId, message, body.draft || {});
    await recordUsage(request, "Luma");
    return noStore(Response.json(result));
  } catch (error) {
    return noStore(Response.json({ error: error instanceof Error ? error.message : "Não foi possível conversar com a Luma." }, { status: 400 }));
  }
}
