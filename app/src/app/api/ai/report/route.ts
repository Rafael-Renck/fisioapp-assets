import { canAccessClinical, getSession, noStore } from "../../../../lib/platform";
import { readDb, type ClinicalEntry } from "../../../../lib/store";

export const runtime = "nodejs";

type GeminiResponse = { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>; error?: { message?: string } };
const requests = new Map<string, number[]>();

function rateAllowed(userId: string) {
  const now = Date.now();
  const recent = (requests.get(userId) || []).filter(time => now - time < 60_000);
  if (recent.length >= 6) return false;
  recent.push(now); requests.set(userId, recent); return true;
}

function clinicalContext(entries: ClinicalEntry[]) {
  const anamnesis = entries.find(entry => entry.kind === "anamnesis");
  const plan = entries.find(entry => entry.kind === "plan");
  const evolutions = entries.filter(entry => entry.kind === "evolution").slice(0, 10);
  return JSON.stringify({
    anamnese: anamnesis?.kind === "anamnesis" ? anamnesis.data : null,
    plano: plan?.kind === "plan" ? plan.data : null,
    evolucoes: evolutions.map(entry => entry.kind === "evolution" ? entry.data : null),
  }).slice(0, 24_000);
}

export async function POST(request: Request) {
  const session = await getSession(request);
  if (!session?.space || session.user.mustChangePassword || !canAccessClinical(session.user.role)) return noStore(Response.json({ error: "Acesso não autorizado." }, { status: 401 }));
  if (!rateAllowed(session.user.id)) return noStore(Response.json({ error: "Muitas solicitações em pouco tempo. Aguarde um minuto." }, { status: 429 }));
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return noStore(Response.json({ error: "A Luma ainda não foi configurada." }, { status: 503 }));

  try {
    const body = await request.json() as { patientId?: unknown; purpose?: unknown };
    const patientId = typeof body.patientId === "string" ? body.patientId.trim() : "";
    const purpose = typeof body.purpose === "string" ? body.purpose.trim().slice(0, 1500) : "";
    if (!patientId) throw new Error("Paciente inválido.");
    const db = await readDb(session.space.id);
    const patient = db.patients.find(item => item.id === patientId);
    if (!patient || patient.status === "Arquivado") return noStore(Response.json({ error: "Prontuário indisponível." }, { status: 404 }));
    const entries = db.clinicalEntries.filter(item => item.patientId === patientId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (!entries.length) throw new Error("O prontuário ainda não possui registros suficientes para gerar um rascunho.");

    const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: "Você auxilia uma fisioterapeuta a preparar um rascunho de laudo em português do Brasil. Use somente fatos existentes no contexto fornecido. Não invente diagnóstico, medidas, testes, sintomas, resultados ou condutas. Quando faltarem dados, deixe o campo conciso e registre a insuficiência em warnings. Escreva em linguagem profissional, clara e objetiva. Não declare incapacidade, prognóstico ou nexo causal sem registro explícito. O texto será obrigatoriamente revisado pela profissional." }] },
        contents: [{ role: "user", parts: [{ text: `Finalidade informada: ${purpose || "não informada"}\n\nRegistros clínicos, sem identificação nominal:\n${clinicalContext(entries)}` }] }],
        generationConfig: {
          temperature: 0.15,
          maxOutputTokens: 2400,
          responseMimeType: "application/json",
          responseJsonSchema: {
            type: "object",
            properties: {
              assessment: { type: "string", description: "Síntese da avaliação fisioterapêutica documentada." },
              findings: { type: "string", description: "Achados clínicos explicitamente registrados." },
              conclusion: { type: "string", description: "Conclusão restrita ao que os registros sustentam." },
              recommendations: { type: "string", description: "Orientações ou condutas já registradas, sem criar recomendações." },
              warnings: { type: "array", items: { type: "string" }, description: "Dados ausentes, ambiguidades e itens que exigem revisão." },
            },
            required: ["assessment", "findings", "conclusion", "recommendations", "warnings"],
            additionalProperties: false,
          },
        },
      }),
      signal: AbortSignal.timeout(40_000), cache: "no-store",
    });
    const result = await response.json() as GeminiResponse;
    if (!response.ok) throw new Error(result.error?.message || "A Luma não conseguiu gerar o laudo.");
    const raw = result.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim();
    if (!raw) throw new Error("A Luma não devolveu o rascunho.");
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const output = {
      assessment: typeof parsed.assessment === "string" ? parsed.assessment.trim() : "",
      findings: typeof parsed.findings === "string" ? parsed.findings.trim() : "",
      conclusion: typeof parsed.conclusion === "string" ? parsed.conclusion.trim() : "",
      recommendations: typeof parsed.recommendations === "string" ? parsed.recommendations.trim() : "",
      warnings: Array.isArray(parsed.warnings) ? parsed.warnings.filter((item): item is string => typeof item === "string").slice(0, 8) : [],
    };
    if (!output.assessment || !output.conclusion) throw new Error("O rascunho recebido está incompleto.");
    return noStore(Response.json(output));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Não foi possível gerar o rascunho do laudo.";
    return noStore(Response.json({ error: message }, { status: 400 }));
  }
}
