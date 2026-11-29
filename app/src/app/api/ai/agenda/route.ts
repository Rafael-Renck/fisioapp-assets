import { canAccessClinical, getSession, noStore } from "../../../../lib/platform";
import { readDb, validDate } from "../../../../lib/store";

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
    const body = await request.json() as { date?: unknown };
    const date = typeof body.date === "string" ? body.date : "";
    if (!validDate(date)) throw new Error("Data inválida.");
    const db = await readDb(session.space.id);
    const daySessions = db.sessions.filter(item => item.date === date).sort((a, b) => a.time.localeCompare(b.time));
    if (!daySessions.length) return noStore(Response.json({ summary: "Não há atendimentos agendados neste dia.", priorities: [] }));

    const context = daySessions.map(item => {
      const patient = db.patients.find(value => value.id === item.patientId);
      const hasEvolution = db.clinicalEntries.some(entry => entry.patientId === item.patientId && entry.kind === "evolution" && entry.data.date === date);
      const service = db.services.find(value => value.id === item.serviceId);
      const location = db.locations.find(value => value.id === item.locationId);
      return {
        sessionId: item.id, time: item.time, duration: item.duration, status: item.status,
        service: service?.name || "não informado", location: location?.name || "não informado",
        insurance: item.insurance || "não informado", authorizationProvided: Boolean(item.authorizationCode?.trim()),
        paymentReview: item.paymentReview?.status || "não conferido", hasEvolution,
        patientActive: patient ? patient.status !== "Arquivado" && patient.status !== "Alta" : false,
        pregnant: Boolean(patient?.pregnant), dueDate: patient?.dueDate || null,
      };
    });
    const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: "Você auxilia uma fisioterapeuta a organizar a agenda diária. Analise somente os dados fornecidos, sem inventar fatos clínicos. Priorize ações concretas: confirmar atendimento agendado, preencher autorização de convênio ausente, registrar evolução após atendimento realizado, conferir pagamento e observar proximidade da DPP. Não sugira diagnóstico ou conduta clínica. Ignore sessões canceladas ou faltosas quando não houver ação útil. Use português do Brasil e seja conciso." }] },
        contents: [{ role: "user", parts: [{ text: `Data: ${date}\nAtendimentos anonimizados:\n${JSON.stringify(context).slice(0, 28_000)}` }] }],
        generationConfig: {
          temperature: 0.15, maxOutputTokens: 1600, responseMimeType: "application/json",
          responseJsonSchema: {
            type: "object", properties: {
              summary: { type: "string", description: "Resumo curto e prático do dia." },
              priorities: { type: "array", items: { type: "object", properties: {
                sessionId: { type: "string" }, title: { type: "string" }, reason: { type: "string" }, action: { type: "string" },
                severity: { type: "string", enum: ["alta", "media", "baixa"] },
              }, required: ["sessionId", "title", "reason", "action", "severity"], additionalProperties: false } },
            }, required: ["summary", "priorities"], additionalProperties: false,
          },
        },
      }), signal: AbortSignal.timeout(35_000), cache: "no-store",
    });
    const result = await response.json() as GeminiResponse;
    if (!response.ok) throw new Error(result.error?.message || "A Luma não conseguiu analisar a agenda.");
    const raw = result.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim();
    if (!raw) throw new Error("A Luma não devolveu a análise.");
    const parsed = JSON.parse(raw) as { summary?: unknown; priorities?: unknown };
    const sessionIds = new Set(daySessions.map(item => item.id));
    const priorities = Array.isArray(parsed.priorities) ? parsed.priorities.flatMap(item => {
      if (!item || typeof item !== "object") return [];
      const value = item as Record<string, unknown>;
      const sessionId = typeof value.sessionId === "string" ? value.sessionId : "";
      if (!sessionIds.has(sessionId)) return [];
      const severity = value.severity === "alta" || value.severity === "media" || value.severity === "baixa" ? value.severity : "baixa";
      return [{ sessionId, title: String(value.title || "Atenção necessária").slice(0, 120), reason: String(value.reason || "").slice(0, 300), action: String(value.action || "").slice(0, 180), severity }];
    }).slice(0, 8) : [];
    return noStore(Response.json({ summary: typeof parsed.summary === "string" ? parsed.summary.trim().slice(0, 500) : "Agenda analisada.", priorities }));
  } catch (error) {
    return noStore(Response.json({ error: error instanceof Error ? error.message : "Não foi possível analisar a agenda." }, { status: 400 }));
  }
}
