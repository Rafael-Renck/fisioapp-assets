import { canAccessClinical, getSession, noStore } from "../../../../lib/platform";
import { readDb } from "../../../../lib/store";

export const runtime = "nodejs";

type GeminiResponse = { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>; error?: { message?: string } };
const requests = new Map<string, number[]>();

function rateAllowed(userId: string) {
  const now = Date.now();
  const recent = (requests.get(userId) || []).filter(time => now - time < 60_000);
  if (recent.length >= 8) return false;
  recent.push(now); requests.set(userId, recent); return true;
}

export async function POST(request: Request) {
  const session = await getSession(request);
  if (!session?.space || session.user.mustChangePassword || !canAccessClinical(session.user.role)) return noStore(Response.json({ error: "Acesso não autorizado." }, { status: 401 }));
  if (!rateAllowed(session.user.id)) return noStore(Response.json({ error: "Muitas solicitações em pouco tempo. Aguarde um minuto." }, { status: 429 }));
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return noStore(Response.json({ error: "A Luma ainda não foi configurada." }, { status: 503 }));

  try {
    const body = await request.json() as { patientId?: unknown; anamnesis?: unknown };
    const patientId = typeof body.patientId === "string" ? body.patientId.trim() : "";
    if (!patientId || !body.anamnesis || typeof body.anamnesis !== "object") throw new Error("Preencha parte da anamnese para receber sugestões.");
    const db = await readDb(session.space.id);
    const patient = db.patients.find(item => item.id === patientId);
    if (!patient || patient.status === "Arquivado" || patient.status === "Alta") return noStore(Response.json({ error: "Paciente indisponível para novos registros." }, { status: 404 }));

    const fields = Object.fromEntries(Object.entries(body.anamnesis as Record<string, unknown>).map(([key, value]) => [key, typeof value === "string" ? value.trim().slice(0, 5000) : ""]));
    if (!Object.values(fields).some(value => value.length >= 5)) throw new Error("Preencha pelo menos uma informação clínica antes de consultar a Luma.");
    const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: "Você auxilia uma fisioterapeuta a conduzir uma anamnese em português do Brasil. Analise somente as informações fornecidas e proponha perguntas complementares curtas que a profissional pode fazer ao paciente. Não responda às perguntas, não complete campos, não invente fatos e não formule diagnóstico. Priorize lacunas relevantes para segurança, funcionalidade, sintomas, antecedentes, medicamentos, objetivos e exame físico. Evite perguntas repetidas e limite-se a itens pertinentes ao contexto." }] },
        contents: [{ role: "user", parts: [{ text: `Anamnese parcial, sem identificação nominal:\n${JSON.stringify(fields).slice(0, 28_000)}` }] }],
        generationConfig: {
          temperature: 0.2, maxOutputTokens: 1400, responseMimeType: "application/json",
          responseJsonSchema: {
            type: "object",
            properties: {
              questions: { type: "array", items: { type: "string" }, description: "Perguntas complementares prioritárias e objetivas." },
              attentionPoints: { type: "array", items: { type: "string" }, description: "Lacunas ou informações que merecem conferência profissional." },
            },
            required: ["questions", "attentionPoints"], additionalProperties: false,
          },
        },
      }),
      signal: AbortSignal.timeout(35_000), cache: "no-store",
    });
    const result = await response.json() as GeminiResponse;
    if (!response.ok) throw new Error(result.error?.message || "A Luma não conseguiu analisar a anamnese.");
    const raw = result.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim();
    if (!raw) throw new Error("A Luma não devolveu sugestões.");
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean = (value: unknown, limit: number) => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string").map(item => item.trim()).filter(Boolean).slice(0, limit) : [];
    const questions = clean(parsed.questions, 8);
    const attentionPoints = clean(parsed.attentionPoints, 5);
    if (!questions.length && !attentionPoints.length) throw new Error("Não foram encontradas sugestões úteis para esta anamnese.");
    return noStore(Response.json({ questions, attentionPoints }));
  } catch (error) {
    return noStore(Response.json({ error: error instanceof Error ? error.message : "Não foi possível analisar a anamnese." }, { status: 400 }));
  }
}
