import { canAccessClinical, getSession, noStore } from "../../../../lib/platform";
import { readDb } from "../../../../lib/store";

export const runtime = "nodejs";

type GeminiResponse = { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>; error?: { message?: string } };
const recentRequests = new Map<string, number[]>();

function allowed(userId: string) {
  const now = Date.now();
  const recent = (recentRequests.get(userId) || []).filter(time => now - time < 60_000);
  if (recent.length >= 10) return false;
  recent.push(now); recentRequests.set(userId, recent); return true;
}

export async function POST(request: Request) {
  const session = await getSession(request);
  if (!session?.space || session.user.mustChangePassword || !canAccessClinical(session.user.role)) return noStore(Response.json({ error: "Acesso não autorizado." }, { status: 401 }));
  if (!allowed(session.user.id)) return noStore(Response.json({ error: "Muitas solicitações em pouco tempo. Aguarde um minuto." }, { status: 429 }));
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return noStore(Response.json({ error: "A Luma ainda não foi configurada." }, { status: 503 }));

  try {
    const body = await request.json() as { patientId?: unknown; notes?: unknown };
    const patientId = typeof body.patientId === "string" ? body.patientId.trim() : "";
    const notes = typeof body.notes === "string" ? body.notes.trim() : "";
    if (!patientId || !notes) throw new Error("Escreva as anotações que deseja organizar.");
    if (notes.length < 10) throw new Error("Inclua um pouco mais de informação antes de pedir ajuda à Luma.");
    if (notes.length > 6000) throw new Error("As anotações devem ter no máximo 6.000 caracteres.");
    const patient = (await readDb(session.space.id)).patients.find(item => item.id === patientId);
    if (!patient || patient.status === "Arquivado" || patient.status === "Alta") return noStore(Response.json({ error: "Paciente indisponível para novos registros." }, { status: 404 }));

    const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: "Você auxilia uma fisioterapeuta a organizar uma evolução clínica em português do Brasil. Reescreva exclusivamente os fatos informados, em linguagem profissional, objetiva e clara. Não crie diagnóstico, medidas, sintomas, condutas, resultados ou dados ausentes. Não dê recomendações médicas. Preserve incertezas e use texto corrido curto. O resultado é apenas um rascunho que será revisado pela profissional." }] },
        contents: [{ role: "user", parts: [{ text: `Organize estas anotações de sessão:\n\n${notes}` }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 1200, responseMimeType: "application/json", responseJsonSchema: { type: "object", properties: { draft: { type: "string", description: "Rascunho fiel às anotações, sem acrescentar fatos." }, warnings: { type: "array", items: { type: "string" }, description: "Ambiguidades que exigem revisão profissional." } }, required: ["draft", "warnings"], additionalProperties: false } },
      }),
      signal: AbortSignal.timeout(30_000), cache: "no-store",
    });
    const result = await response.json() as GeminiResponse;
    if (!response.ok) throw new Error(result.error?.message || "A Luma não conseguiu gerar o rascunho.");
    const raw = result.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim();
    if (!raw) throw new Error("A Luma não devolveu um rascunho.");
    const parsed = JSON.parse(raw) as { draft?: unknown; warnings?: unknown };
    const draft = typeof parsed.draft === "string" ? parsed.draft.trim() : "";
    const warnings = Array.isArray(parsed.warnings) ? parsed.warnings.filter((item): item is string => typeof item === "string").slice(0, 5) : [];
    if (!draft || draft.length > 10000) throw new Error("O rascunho recebido é inválido.");
    return noStore(Response.json({ draft, warnings, model }));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Não foi possível organizar a evolução.";
    return noStore(Response.json({ error: message }, { status: 400 }));
  }
}
